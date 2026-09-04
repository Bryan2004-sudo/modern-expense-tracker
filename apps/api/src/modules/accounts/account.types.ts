import type { AccountType } from '@expense-tracker/contracts';

export interface AccountRecord {
  id: string;
  userId: string;
  name: string;
  normalizedName: string;
  type: AccountType;
  currencyCode: string;
  openingBalance: string;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AccountBalanceRecord extends AccountRecord {
  balance: string;
}

export interface CreateAccountRecord {
  userId: string;
  name: string;
  normalizedName: string;
  type: AccountType;
  currencyCode: string;
  openingBalance: string;
}

export interface UpdateAccountRecord {
  name?: string;
  normalizedName?: string;
  type?: AccountType;
  openingBalance?: string;
  isArchived?: boolean;
}
