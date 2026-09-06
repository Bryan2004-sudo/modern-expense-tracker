import type {
  AuthenticatedUserDto,
  PageDto,
  SavingsHistoryQuery,
  EligibleSavingsTransferDto,
} from '@expense-tracker/contracts';
export type SavingsOwner = Pick<AuthenticatedUserDto, 'id' | 'baseCurrency'>;
export interface GoalRecord {
  id: string;
  userId: string;
  name: string;
  normalizedName: string;
  targetAmount: string;
  currencyCode: string;
  targetDate: Date | null;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  currentAmount: string;
  contributionCount: number;
}
export interface ContributionRecord {
  id: string;
  savingsGoalId: string;
  accountId: string | null;
  transactionId: string | null;
  sourceAmount: string;
  sourceCurrencyCode: string;
  amount: string;
  exchangeRateToGoal: string;
  exchangeRateEffectiveOn: Date;
  exchangeRateProvider: string;
  contributedOn: Date;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}
export type ContributionSave = Omit<ContributionRecord, 'id' | 'createdAt' | 'updatedAt'>;
export interface SavingsTransferRecord {
  id: string;
  userId: string;
  type: string;
  destinationAccountId: string | null;
  destinationAmount: string | null;
  destinationCurrencyCode: string | null;
  destinationBaseAmount: string | null;
  destinationExchangeRateToBase: string | null;
  baseCurrencyCode: string;
  occurredOn: Date;
  exchangeRateEffectiveOn: Date;
  exchangeRateProvider: string;
  updatedAt: Date;
  linkedGoalId: string | null;
}
export interface GoalCreate {
  name: string;
  normalizedName: string;
  targetAmount: string;
  currencyCode: string;
  targetDate: Date | null;
}
export type GoalUpdate = Partial<Omit<GoalCreate, 'currencyCode'>> & { isArchived?: boolean };
export interface SavingsRepository {
  list(userId: string, includeArchived: boolean): Promise<GoalRecord[]>;
  find(userId: string, id: string): Promise<GoalRecord | null>;
  create(userId: string, input: GoalCreate): Promise<GoalRecord>;
  update(userId: string, id: string, input: GoalUpdate): Promise<GoalRecord>;
  history(
    userId: string,
    goalId: string,
    query: SavingsHistoryQuery,
  ): Promise<PageDto<ContributionRecord>>;
  eligibleTransfers(
    userId: string,
    query: SavingsHistoryQuery,
  ): Promise<PageDto<EligibleSavingsTransferDto>>;
  findTransfer(userId: string, id: string): Promise<SavingsTransferRecord | null>;
  addContribution(
    userId: string,
    input: ContributionSave,
    expectedTransfer?: SavingsTransferRecord,
  ): Promise<ContributionRecord>;
  removeContribution(userId: string, goalId: string, id: string): Promise<boolean>;
}
