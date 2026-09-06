import type {
  CreateSavingsGoalInput,
  UpdateSavingsGoalInput,
  CreateSavingsContributionInput,
  SavingsGoalDto,
  SavingsGoalContributionDto,
  SavingsHistoryQuery,
  PageDto,
} from '@expense-tracker/contracts';
import { AppError } from '../../shared/errors/app-error';
import { moneyUnits, positiveMoney, savingsProgress } from '../../shared/utils/fixed-money';
import { cleanDisplayName, normalizeName } from '../../shared/utils/normalize-name';
import type { CurrencyServicePort } from '../currencies/currency.types';
import type { AccountRepository } from '../accounts/account.repository';
import type {
  ContributionRecord,
  ContributionSave,
  GoalRecord,
  GoalUpdate,
  SavingsOwner,
  SavingsRepository,
} from './savings.types';

function goalDto(goal: GoalRecord): SavingsGoalDto {
  const amounts = moneyUnits(goal.currentAmount) === 0n ? [] : [goal.currentAmount];
  return {
    id: goal.id,
    name: goal.name,
    targetAmount: positiveMoney(goal.targetAmount),
    ...savingsProgress(goal.targetAmount, amounts),
    currencyCode: goal.currencyCode,
    targetDate: goal.targetDate?.toISOString().slice(0, 10) ?? null,
    isArchived: goal.isArchived,
    contributionCount: goal.contributionCount,
    createdAt: goal.createdAt.toISOString(),
    updatedAt: goal.updatedAt.toISOString(),
  };
}
function contributionDto(row: ContributionRecord, currency: string): SavingsGoalContributionDto {
  return {
    ...row,
    goalCurrencyCode: currency,
    sourceAmount: positiveMoney(row.sourceAmount),
    amount: positiveMoney(row.amount),
    contributedOn: row.contributedOn.toISOString().slice(0, 10),
    exchangeRateEffectiveOn: row.exchangeRateEffectiveOn.toISOString().slice(0, 10),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
function translateUnique(error: unknown): never {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002')
    throw new AppError(
      409,
      'SAVINGS_CONFLICT',
      'This goal name or transfer link is already in use. Choose another name or transfer.',
    );
  throw error;
}
export class SavingsService {
  public constructor(
    private readonly repository: SavingsRepository,
    private readonly currency: CurrencyServicePort,
    private readonly accounts: Pick<AccountRepository, 'findById'>,
  ) {}
  public async list(owner: SavingsOwner, includeArchived: boolean): Promise<SavingsGoalDto[]> {
    return (await this.repository.list(owner.id, includeArchived)).map(goalDto);
  }
  public async get(owner: SavingsOwner, id: string): Promise<SavingsGoalDto> {
    return goalDto(await this.requireGoal(owner, id));
  }
  public async create(owner: SavingsOwner, input: CreateSavingsGoalInput): Promise<SavingsGoalDto> {
    const currencyCode = await this.currency.assertSupportedCurrency(input.currencyCode);
    try {
      return goalDto(
        await this.repository.create(owner.id, {
          name: cleanDisplayName(input.name),
          normalizedName: normalizeName(input.name),
          targetAmount: positiveMoney(input.targetAmount),
          currencyCode,
          targetDate: input.targetDate ? new Date(`${input.targetDate}T00:00:00.000Z`) : null,
        }),
      );
    } catch (error: unknown) {
      return translateUnique(error);
    }
  }
  public async update(
    owner: SavingsOwner,
    id: string,
    input: UpdateSavingsGoalInput,
  ): Promise<SavingsGoalDto> {
    await this.requireGoal(owner, id);
    const data: GoalUpdate = {};
    if (input.name !== undefined) {
      data.name = cleanDisplayName(input.name);
      data.normalizedName = normalizeName(input.name);
    }
    if (input.targetAmount !== undefined) data.targetAmount = positiveMoney(input.targetAmount);
    if (input.targetDate !== undefined)
      data.targetDate = input.targetDate ? new Date(`${input.targetDate}T00:00:00.000Z`) : null;
    if (input.isArchived !== undefined) data.isArchived = input.isArchived;
    try {
      return goalDto(await this.repository.update(owner.id, id, data));
    } catch (error: unknown) {
      return translateUnique(error);
    }
  }
  public async archive(
    owner: SavingsOwner,
    id: string,
  ): Promise<{ id: string; disposition: 'archived' }> {
    await this.requireGoal(owner, id);
    await this.repository.update(owner.id, id, { isArchived: true });
    return { id, disposition: 'archived' };
  }
  public async history(
    owner: SavingsOwner,
    id: string,
    query: SavingsHistoryQuery,
  ): Promise<PageDto<SavingsGoalContributionDto>> {
    const goal = await this.requireGoal(owner, id);
    const page = await this.repository.history(owner.id, id, query);
    return { ...page, items: page.items.map((item) => contributionDto(item, goal.currencyCode)) };
  }
  public async eligibleTransfers(owner: SavingsOwner, query: SavingsHistoryQuery) {
    return this.repository.eligibleTransfers(owner.id, query);
  }
  public async contribute(
    owner: SavingsOwner,
    id: string,
    input: CreateSavingsContributionInput,
  ): Promise<SavingsGoalContributionDto> {
    const goal = await this.requireGoal(owner, id, true);
    if (input.transactionId)
      throw new AppError(
        422,
        'USE_TRANSFER_LINK',
        'Use the transfer-link action to allocate an existing transfer.',
      );
    const sourceAmount = positiveMoney(input.sourceAmount);
    const sourceCurrency = await this.currency.assertSupportedCurrency(input.sourceCurrencyCode);
    if (input.accountId) {
      const account = await this.accounts.findById(owner.id, input.accountId);
      if (!account || account.userId !== owner.id)
        throw new AppError(404, 'ACCOUNT_NOT_FOUND', 'The selected account was not found.');
      if (account.isArchived)
        throw new AppError(
          409,
          'ACCOUNT_ARCHIVED',
          'Restore this account before adding a manual contribution.',
        );
      if (account.currencyCode !== sourceCurrency)
        throw new AppError(
          422,
          'CONTRIBUTION_CURRENCY_MISMATCH',
          'Use the selected account currency for this contribution.',
        );
    }
    const contributedOn = new Date(`${input.contributedOn}T00:00:00.000Z`);
    const converted = await this.currency.convertSigned(
      sourceAmount,
      sourceCurrency,
      goal.currencyCode,
      contributedOn,
    );
    // This records progress only. It intentionally does not create a ledger
    // expense, credit an account, or silently spend the same money twice.
    const saved = await this.repository.addContribution(owner.id, {
      savingsGoalId: id,
      accountId: input.accountId ?? null,
      transactionId: null,
      sourceAmount,
      sourceCurrencyCode: sourceCurrency,
      amount: positiveMoney(converted.targetAmount),
      exchangeRateToGoal: converted.rate,
      exchangeRateEffectiveOn: converted.effectiveDate,
      exchangeRateProvider: converted.provider,
      contributedOn,
      notes: input.notes?.trim() || null,
    });
    return contributionDto(saved, goal.currencyCode);
  }
  public async linkTransfer(
    owner: SavingsOwner,
    id: string,
    transactionId: string,
  ): Promise<SavingsGoalContributionDto> {
    const goal = await this.requireGoal(owner, id, true);
    const transfer = await this.repository.findTransfer(owner.id, transactionId);
    if (!transfer || transfer.userId !== owner.id)
      throw new AppError(404, 'TRANSACTION_NOT_FOUND', 'The selected transfer was not found.');
    if (
      transfer.type !== 'TRANSFER' ||
      !transfer.destinationAccountId ||
      !transfer.destinationAmount ||
      !transfer.destinationCurrencyCode
    ) {
      throw new AppError(
        422,
        'SAVINGS_TRANSFER_REQUIRED',
        'Only an existing account transfer can be linked to a savings goal.',
      );
    }
    if (transfer.linkedGoalId)
      throw new AppError(
        409,
        'TRANSFER_ALREADY_ALLOCATED',
        'This transfer is already allocated to a goal. Remove its existing link first.',
      );
    const amount = positiveMoney(transfer.destinationAmount);
    let goalAmount: string;
    let rate: string;
    let effectiveOn: Date;
    let provider: string;
    if (goal.currencyCode === transfer.destinationCurrencyCode) {
      goalAmount = amount;
      rate = '1.000000000000';
      effectiveOn = transfer.occurredOn;
      provider = 'IDENTITY';
    } else if (
      goal.currencyCode === transfer.baseCurrencyCode &&
      transfer.destinationBaseAmount &&
      transfer.destinationExchangeRateToBase
    ) {
      // Reuse the original ledger snapshot, not today's exchange rate.
      goalAmount = positiveMoney(transfer.destinationBaseAmount);
      rate = transfer.destinationExchangeRateToBase;
      effectiveOn = transfer.exchangeRateEffectiveOn;
      provider = transfer.exchangeRateProvider;
    } else {
      const converted = await this.currency.convertSigned(
        amount,
        transfer.destinationCurrencyCode,
        goal.currencyCode,
        transfer.exchangeRateEffectiveOn,
      );
      goalAmount = positiveMoney(converted.targetAmount);
      rate = converted.rate;
      effectiveOn = converted.effectiveDate;
      provider = converted.provider;
    }
    const input: ContributionSave = {
      savingsGoalId: id,
      accountId: transfer.destinationAccountId,
      transactionId: transfer.id,
      sourceAmount: amount,
      sourceCurrencyCode: transfer.destinationCurrencyCode,
      amount: goalAmount,
      exchangeRateToGoal: rate,
      exchangeRateEffectiveOn: effectiveOn,
      exchangeRateProvider: provider,
      contributedOn: transfer.occurredOn,
      notes: 'Allocated from an existing account transfer.',
    };
    try {
      return contributionDto(
        await this.repository.addContribution(owner.id, input, transfer),
        goal.currencyCode,
      );
    } catch (error: unknown) {
      return translateUnique(error);
    }
  }
  public async remove(owner: SavingsOwner, goalId: string, id: string): Promise<{ id: string }> {
    await this.requireGoal(owner, goalId);
    if (!(await this.repository.removeContribution(owner.id, goalId, id)))
      throw new AppError(
        404,
        'CONTRIBUTION_NOT_FOUND',
        'The requested contribution was not found.',
      );
    // Unlinking is not a withdrawal. The original transfer remains unchanged.
    return { id };
  }
  private async requireGoal(
    owner: SavingsOwner,
    id: string,
    requireActive = false,
  ): Promise<GoalRecord> {
    const goal = await this.repository.find(owner.id, id);
    if (!goal || goal.userId !== owner.id)
      throw new AppError(
        404,
        'SAVINGS_GOAL_NOT_FOUND',
        'The requested savings goal was not found.',
      );
    if (requireActive && goal.isArchived)
      throw new AppError(409, 'GOAL_ARCHIVED', 'Restore the goal before adding contributions.');
    return goal;
  }
}
