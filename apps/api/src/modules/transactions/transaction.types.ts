import type { AccountType, CategoryType, TransactionType } from '@expense-tracker/contracts';

export interface TransactionAccountRecord {
  id: string;
  name: string;
  type: AccountType;
}

export interface TransactionCategoryRecord {
  id: string;
  name: string;
  type: CategoryType;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  type: TransactionType;
  amount: string;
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
  occurredOn: Date;
  notes: string | null;
}

export type UpdateTransactionRecord = Omit<SaveTransactionRecord, 'userId'>;

export interface TransactionTotalsRecord {
  income: string;
  expense: string;
}
