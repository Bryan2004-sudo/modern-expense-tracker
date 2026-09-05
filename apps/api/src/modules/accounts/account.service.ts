import type {
  AccountDto,
  AccountType,
  CreateAccountInput,
  DeleteAccountResultDto,
  UpdateAccountInput,
} from '@expense-tracker/contracts';
import Decimal from 'decimal.js';
import {
  MONEY_DECIMAL_PLACES,
  normalizeCurrencyCode,
} from '../../shared/currency/currency-conversion';
import { AppError } from '../../shared/errors/app-error';
import { toIsoDate } from '../../shared/utils/date';
import { cleanDisplayName, normalizeName } from '../../shared/utils/normalize-name';
import type { CurrencyServicePort, ResolvedExchangeRate } from '../currencies/currency.types';
import type { AccountRepository } from './account.repository';
import type { AccountBalanceRecord, AccountRecord } from './account.types';

function asMoney(value: string): string {
  return new Decimal(value).toFixed(MONEY_DECIMAL_PLACES);
}

function applyRate(value: string, rate: string): string {
  return new Decimal(value)
    .times(rate)
    .toDecimalPlaces(MONEY_DECIMAL_PLACES, Decimal.ROUND_HALF_UP)
    .toFixed(MONEY_DECIMAL_PLACES);
}

function storedOpeningBalance(type: AccountType, value: string): string {
  const amount = new Decimal(value);
  return (type === 'CREDIT_CARD' ? amount.abs().negated() : amount).toFixed(MONEY_DECIMAL_PLACES);
}

function toDto(
  account: AccountBalanceRecord,
  baseCurrencyCode: string,
  rate: ResolvedExchangeRate,
): AccountDto {
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    currencyCode: account.currencyCode,
    openingBalance: asMoney(account.openingBalance),
    balance: asMoney(account.balance),
    baseCurrencyCode,
    baseOpeningBalance: applyRate(account.openingBalance, rate.rate),
    baseBalance: applyRate(account.balance, rate.rate),
    exchangeRateToBase: new Decimal(rate.rate).toFixed(12),
    exchangeRateEffectiveOn: toIsoDate(rate.effectiveDate),
    exchangeRateProvider: rate.provider,
    exchangeRateStatus: rate.status,
    isArchived: account.isArchived,
    createdAt: account.createdAt.toISOString(),
    updatedAt: account.updatedAt.toISOString(),
  };
}

export class AccountService {
  public constructor(
    private readonly repository: AccountRepository,
    private readonly currencyService: CurrencyServicePort,
  ) {}

  public async list(userId: string, includeArchived: boolean): Promise<AccountDto[]> {
    const [accounts, baseCurrencyCode] = await Promise.all([
      this.repository.findAllWithBalances(userId, includeArchived),
      this.requireBaseCurrency(userId),
    ]);
    const rateByCurrency = new Map<string, Promise<ResolvedExchangeRate>>();

    return Promise.all(
      accounts.map(async (account) => {
        let rate = rateByCurrency.get(account.currencyCode);
        if (!rate) {
          rate = this.currencyService.getRate(account.currencyCode, baseCurrencyCode);
          rateByCurrency.set(account.currencyCode, rate);
        }
        return toDto(account, baseCurrencyCode, await rate);
      }),
    );
  }

  public async get(userId: string, id: string): Promise<AccountDto> {
    const [account, baseCurrencyCode, accounts] = await Promise.all([
      this.requireAccount(userId, id),
      this.requireBaseCurrency(userId),
      this.repository.findAllWithBalances(userId, true),
    ]);
    const balanced = accounts.find((item) => item.id === account.id);
    if (!balanced) throw this.notFound();
    const rate = await this.currencyService.getRate(account.currencyCode, baseCurrencyCode);
    return toDto(balanced, baseCurrencyCode, rate);
  }

  public async create(userId: string, input: CreateAccountInput): Promise<AccountDto> {
    const name = cleanDisplayName(input.name);
    const normalizedName = normalizeName(name);
    await this.assertUniqueName(userId, normalizedName);

    const baseCurrencyCode = await this.requireBaseCurrency(userId);
    const currencyCode = await this.currencyService.assertSupportedCurrency(
      input.currencyCode ?? baseCurrencyCode,
    );

    // Prime the official-rate cache before storing a foreign-currency account.
    // This prevents an account from being created when its balance cannot be
    // represented on the base-currency dashboard.
    const rate = await this.currencyService.getRate(currencyCode, baseCurrencyCode);
    const created = await this.repository.create({
      userId,
      name,
      normalizedName,
      type: input.type,
      currencyCode,
      openingBalance: storedOpeningBalance(input.type, input.openingBalance),
    });

    return toDto({ ...created, balance: created.openingBalance }, baseCurrencyCode, rate);
  }

  public async update(userId: string, id: string, input: UpdateAccountInput): Promise<AccountDto> {
    const current = await this.requireAccount(userId, id);
    const update: {
      name?: string;
      normalizedName?: string;
      type?: AccountType;
      openingBalance?: string;
      isArchived?: boolean;
    } = {};

    if (
      input.currencyCode !== undefined &&
      normalizeCurrencyCode(input.currencyCode) !== current.currencyCode
    ) {
      throw new AppError(
        409,
        'ACCOUNT_CURRENCY_LOCKED',
        'An account currency cannot be changed after the account is created.',
      );
    }

    if (input.name !== undefined) {
      const name = cleanDisplayName(input.name);
      const normalizedName = normalizeName(name);
      await this.assertUniqueName(userId, normalizedName, id);
      update.name = name;
      update.normalizedName = normalizedName;
    }

    const nextType = input.type ?? current.type;
    if (input.type !== undefined && input.type !== current.type) {
      const usageCount = await this.repository.countTransactions(userId, id);
      if (usageCount > 0) {
        throw new AppError(
          409,
          'ACCOUNT_TYPE_LOCKED',
          'An account type cannot be changed after the account has transactions.',
        );
      }
      update.type = input.type;
    }

    if (input.openingBalance !== undefined) {
      update.openingBalance = storedOpeningBalance(nextType, input.openingBalance);
    } else if (input.type !== undefined && input.type !== current.type) {
      const currentAbsolute = new Decimal(current.openingBalance).abs().toString();
      update.openingBalance = storedOpeningBalance(nextType, currentAbsolute);
    }

    if (input.isArchived !== undefined) update.isArchived = input.isArchived;

    await this.repository.update(userId, id, update);
    return this.get(userId, id);
  }

  public async delete(userId: string, id: string): Promise<DeleteAccountResultDto> {
    await this.requireAccount(userId, id);
    const usageCount = await this.repository.countTransactions(userId, id);

    if (usageCount > 0) {
      await this.repository.update(userId, id, { isArchived: true });
      return { id, disposition: 'archived' };
    }

    await this.repository.delete(userId, id);
    return { id, disposition: 'deleted' };
  }

  private async requireBaseCurrency(userId: string): Promise<string> {
    const currencyCode = await this.repository.findUserBaseCurrency(userId);
    if (!currencyCode) {
      throw new AppError(404, 'USER_NOT_FOUND', 'The authenticated user profile was not found.');
    }
    return normalizeCurrencyCode(currencyCode);
  }

  private async requireAccount(userId: string, id: string): Promise<AccountRecord> {
    const account = await this.repository.findById(userId, id);
    if (!account) throw this.notFound();
    return account;
  }

  private async assertUniqueName(
    userId: string,
    normalizedName: string,
    excludeId?: string,
  ): Promise<void> {
    if (await this.repository.findByNormalizedName(userId, normalizedName, excludeId)) {
      throw new AppError(
        409,
        'DUPLICATE_ACCOUNT_NAME',
        'You already have an account with this name, including archived accounts.',
      );
    }
  }

  private notFound(): AppError {
    return new AppError(404, 'ACCOUNT_NOT_FOUND', 'The requested account was not found.');
  }
}
