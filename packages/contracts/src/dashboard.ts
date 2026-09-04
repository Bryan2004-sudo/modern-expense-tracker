import type { AccountType } from './account';
import type { TransactionDto } from './transaction';

export interface DashboardAccountBalanceDto {
  id: string;
  name: string;
  type: AccountType;
  currencyCode: string;
  balance: string;
}

export interface DashboardSummaryDto {
  currency: string;
  totalBalance: string;
  totalIncome: string;
  totalExpense: string;
  netCashFlow: string;
  accountBalances: DashboardAccountBalanceDto[];
  recentTransactions: TransactionDto[];
}
