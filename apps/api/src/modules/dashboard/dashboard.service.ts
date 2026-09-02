import type { DashboardSummaryDto } from '@expense-tracker/contracts';
import Decimal from 'decimal.js';
import type { AccountRepository } from '../accounts/account.repository';
import type { TransactionService } from '../transactions/transaction.service';
import type { TransactionRepository } from '../transactions/transaction.repository';

export class DashboardService {
  public constructor(
    private readonly accountRepository: AccountRepository,
    private readonly transactionRepository: TransactionRepository,
    private readonly transactionService: TransactionService,
  ) {}

  public async summary(userId: string, currency: string): Promise<DashboardSummaryDto> {
    const [accounts, totals, recentTransactions] = await Promise.all([
      this.accountRepository.findAllWithBalances(userId, false),
      this.transactionRepository.getTotals(userId),
      this.transactionService.recent(userId, 5),
    ]);

    const totalBalance = accounts.reduce(
      (sum, account) => sum.plus(account.balance),
      new Decimal(0),
    );
    const income = new Decimal(totals.income);
    const expense = new Decimal(totals.expense);

    return {
      currency,
      totalBalance: totalBalance.toFixed(4),
      totalIncome: income.toFixed(4),
      totalExpense: expense.toFixed(4),
      netCashFlow: income.minus(expense).toFixed(4),
      accountBalances: accounts.map((account) => ({
        id: account.id,
        name: account.name,
        type: account.type,
        balance: new Decimal(account.balance).toFixed(4),
      })),
      recentTransactions,
    };
  }
}
