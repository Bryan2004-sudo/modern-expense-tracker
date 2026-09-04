import type {
  AccountDto,
  AccountType,
  CreateAccountInput,
  DeleteAccountResultDto,
  UpdateAccountInput,
} from '@expense-tracker/contracts';
import Decimal from 'decimal.js';
import { normalizeCurrencyCode } from '../../shared/currency/currency-conversion';
import { AppError } from '../../shared/errors/app-error';
import { cleanDisplayName, normalizeName } from '../../shared/utils/normalize-name';
import type { AccountBalanceRecord, AccountRecord } from './account.types';
import type { AccountRepository } from './account.repository';

function asMoney(value: string): string {
  return new Decimal(value).toFixed(4);
}

function storedOpeningBalance(type: AccountType, value: string): string {
  const amount = new Decimal(value);
  return (type === 'CREDIT_CARD' ? amount.abs().negated() : amount).toFixed(4);
}

function toDto(account: AccountBalanceRecord): AccountDto {
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    currencyCode: account.currencyCode,
    openingBalance: asMoney(account.openingBalance),
    balance: asMoney(account.balance),
    isArchived: account.isArchived,
    createdAt: account.createdAt.toISOString(),
    updatedAt: account.updatedAt.toISOString(),
  };
}

export class AccountService {
  public constructor(private readonly repository: AccountRepository) {}

  public async list(userId: string, includeArchived: boolean): Promise<AccountDto[]> {
    return (await this.repository.findAllWithBalances(userId, includeArchived)).map(toDto);
  }

  public async get(userId: string, id: string): Promise<AccountDto> {
    const account = await this.requireAccount(userId, id);
    const balanced = (await this.repository.findAllWithBalances(userId, true)).find(
      (item) => item.id === account.id,
    );
    if (!balanced) throw this.notFound();
    return toDto(balanced);
  }

  public async create(userId: string, input: CreateAccountInput): Promise<AccountDto> {
    const name = cleanDisplayName(input.name);
    const normalizedName = normalizeName(name);
    await this.assertUniqueName(userId, normalizedName);

    const currencyCode = await this.repository.findUserBaseCurrency(userId);
    if (!currencyCode) {
      throw new AppError(404, 'USER_NOT_FOUND', 'The authenticated user profile was not found.');
    }

    const created = await this.repository.create({
      userId,
      name,
      normalizedName,
      type: input.type,
      currencyCode: normalizeCurrencyCode(currencyCode),
      openingBalance: storedOpeningBalance(input.type, input.openingBalance),
    });

    return toDto({ ...created, balance: created.openingBalance });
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
