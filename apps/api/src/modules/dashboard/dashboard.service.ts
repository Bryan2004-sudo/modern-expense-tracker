import type { DashboardSummaryDto } from '@expense-tracker/contracts';
import Decimal from 'decimal.js';
import { normalizeCurrencyCode } from '../../shared/currency/currency-conversion';
import { AppError } from '../../shared/errors/app-error';
import type { AccountRepository } from '../accounts/account.repository';
import type { TransactionRepository } from '../transactions/transaction.repository';
import type { TransactionService } from '../transactions/transaction.service';

export class DashboardService {
  public constructor(
    private readonly accountRepository: AccountRepository,
    private readonly transactionRepository: TransactionRepository,
    private readonly transactionService: TransactionService,
  ) {}

  public async summary(userId: string, currency: string): Promise<DashboardSummaryDto> {
    const normalizedCurrency = normalizeCurrencyCode(currency);
    const [accounts, totals, recentTransactions] = await Promise.all([
      this.accountRepository.findAllWithBalances(userId, false),
      this.transactionRepository.getTotals(userId),
      this.transactionService.recent(userId, 5),
    ]);

    // This foundation release keeps the Phase 1 dashboard correct while the
    // official-rate repository and converted account-balance query are added in
    // the next Phase 2 increment.
    if (accounts.some((account) => account.currencyCode !== normalizedCurrency)) {
      throw new AppError(
        503,
        'EXCHANGE_RATE_SERVICE_NOT_READY',
        'Converted dashboard balances will be enabled with the Phase 2 rate provider.',
      );
    }

    const totalBalance = accounts.reduce(
      (sum, account) => sum.plus(account.balance),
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
        balance: new Decimal(account.balance).toFixed(4),
      })),
      recentTransactions,
    };
  }
}
