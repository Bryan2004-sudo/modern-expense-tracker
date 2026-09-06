import type { AccountType, CategoryType, TransactionType } from '@expense-tracker/contracts';

export interface TransactionAccountRecord {
  id: string;
  name: string;
  type: AccountType;
  currencyCode: string;
}

export interface TransactionCategoryRecord {
  id: string;
  name: string;
  type: CategoryType;
}

export interface TransactionRecord {
  linkedSavingsGoalId?: string | null;
  id: string;
  userId: string;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  type: TransactionType;
  amount: string;
  currencyCode: string;
  baseCurrencyCode: string;
  exchangeRateToBase: string;
  baseAmount: string;
  exchangeRateEffectiveOn: Date;
  exchangeRateProvider: string;
  destinationAmount: string | null;
  destinationCurrencyCode: string | null;
  destinationExchangeRateToBase: string | null;
  destinationBaseAmount: string | null;
  occurredOn: Date;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  account: TransactionAccountRecord;
  destinationAccount: TransactionAccountRecord | null;
  category: TransactionCategoryRecord | null;
}

export interface SaveTransactionRecord {
  userId: string;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  type: TransactionType;
  amount: string;
  currencyCode: string;
  baseCurrencyCode: string;
  exchangeRateToBase: string;
  baseAmount: string;
  exchangeRateEffectiveOn: Date;
  exchangeRateProvider: string;
  destinationAmount: string | null;
  destinationCurrencyCode: string | null;
  destinationExchangeRateToBase: string | null;
  destinationBaseAmount: string | null;
  occurredOn: Date;
  notes: string | null;
}

export type UpdateTransactionRecord = Omit<SaveTransactionRecord, 'userId'>;

export interface TransactionTotalsRecord {
  income: string;
  expense: string;
}
