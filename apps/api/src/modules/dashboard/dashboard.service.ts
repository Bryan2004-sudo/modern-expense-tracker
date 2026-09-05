import type { AccountDto, DashboardSummaryDto, TransactionDto } from '@expense-tracker/contracts';
import Decimal from 'decimal.js';
import { normalizeCurrencyCode } from '../../shared/currency/currency-conversion';
import type { TransactionTotalsRecord } from '../transactions/transaction.types';

export interface DashboardAccountService {
  list(userId: string, includeArchived: boolean): Promise<AccountDto[]>;
}

export interface DashboardTransactionRepository {
  getTotals(userId: string): Promise<TransactionTotalsRecord>;
}

export interface DashboardTransactionService {
  recent(userId: string, limit: number): Promise<TransactionDto[]>;
}

export class DashboardService {
  public constructor(
    private readonly accountService: DashboardAccountService,
    private readonly transactionRepository: DashboardTransactionRepository,
    private readonly transactionService: DashboardTransactionService,
  ) {}

  public async summary(userId: string, currency: string): Promise<DashboardSummaryDto> {
    const normalizedCurrency = normalizeCurrencyCode(currency);
    const [accounts, totals, recentTransactions] = await Promise.all([
      this.accountService.list(userId, false),
      this.transactionRepository.getTotals(userId),
      this.transactionService.recent(userId, 5),
    ]);

    const totalBalance = accounts.reduce(
      (sum, account) => sum.plus(account.baseBalance),
      new Decimal(0),
    );
    const income = new Decimal(totals.income);
    const expense = new Decimal(totals.expense);

    return {
      currency: normalizedCurrency,
      totalBalance: totalBalance.toFixed(4),
      totalIncome: income.toFixed(4),
      totalExpense: expense.toFixed(4),
      netCashFlow: income.minus(expense).toFixed(4),
      accountBalances: accounts.map((account) => ({
        id: account.id,
        name: account.name,
        type: account.type,
        currencyCode: account.currencyCode,
        balance: account.balance,
        baseCurrencyCode: account.baseCurrencyCode,
        baseBalance: account.baseBalance,
        exchangeRateToBase: account.exchangeRateToBase,
        exchangeRateEffectiveOn: account.exchangeRateEffectiveOn,
        exchangeRateProvider: account.exchangeRateProvider,
        exchangeRateStatus: account.exchangeRateStatus,
      })),
      recentTransactions,
    };
  }
}
