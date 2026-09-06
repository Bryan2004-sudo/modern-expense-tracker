import { dateInTimeZone, parseCalendarDate, reportingRange } from '@expense-tracker/contracts';
import type { AnalyticsOverviewDto, AnalyticsPeriodQuery } from '@expense-tracker/contracts';
import { AppError } from '../../shared/errors/app-error';
import { moneyString, moneyUnits, percentage } from '../../shared/utils/fixed-money';
import type { AnalyticsOwner, AnalyticsRepository } from './analytics.types';

export class AnalyticsService {
  public constructor(
    private readonly repository: AnalyticsRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}
  public async overview(
    owner: AnalyticsOwner,
    query: AnalyticsPeriodQuery,
  ): Promise<AnalyticsOverviewDto> {
    const anchor = query.date ?? dateInTimeZone(this.now(), owner.timeZone);
    const range = reportingRange(query.period, anchor);
    const rows = await this.repository.aggregate(
      owner.id,
      parseCalendarDate(range.from),
      parseCalendarDate(range.endExclusive),
    );
    const buckets = new Map(range.buckets.map((key) => [key, { income: 0n, expense: 0n }]));
    const categories = new Map<string, { name: string; amount: bigint }>();
    let income = 0n;
    let expense = 0n;
    let count = 0;
    for (const row of rows) {
      if (row.baseCurrencyCode.trim() !== owner.baseCurrency) {
        throw new AppError(
          409,
          'ANALYTICS_CURRENCY_MISMATCH',
          'Stored transaction currencies do not match your reporting currency.',
        );
      }
      const amount = moneyUnits(row.amount);
      if (amount < 0n)
        throw new AppError(409, 'ANALYTICS_DATA_INVALID', 'Historical amounts cannot be negative.');
      const day = row.occurredOn.toISOString().slice(0, 10);
      const bucket = buckets.get(range.granularity === 'MONTH' ? day.slice(0, 7) : day);
      if (!bucket)
        throw new AppError(
          409,
          'ANALYTICS_DATA_INVALID',
          'A transaction is outside the selected reporting period.',
        );
      count += row.count;
      if (row.type === 'INCOME') {
        income += amount;
        bucket.income += amount;
      } else if (row.type === 'EXPENSE') {
        expense += amount;
        bucket.expense += amount;
        const id = row.categoryId ?? 'uncategorized';
        const existing = categories.get(id) ?? { name: row.categoryName, amount: 0n };
        existing.amount += amount;
        categories.set(id, existing);
      }
    }
    const categoryRows = [...categories].sort(([leftId, left], [rightId, right]) => {
      if (left.amount !== right.amount) return left.amount > right.amount ? -1 : 1;
      return left.name.localeCompare(right.name) || leftId.localeCompare(rightId);
    });
    return {
      period: query.period,
      from: range.from,
      to: range.to,
      granularity: range.granularity,
      timeZone: owner.timeZone,
      currencyCode: owner.baseCurrency,
      totalIncome: moneyString(income),
      totalExpense: moneyString(expense),
      netCashFlow: moneyString(income - expense),
      transactionCount: count,
      categories: categoryRows.map(([categoryId, item]) => ({
        categoryId,
        categoryName: item.name,
        amount: moneyString(item.amount),
        percentage: expense === 0n ? 0 : percentage(item.amount, expense),
      })),
      trend: [...buckets].map(([key, value]) => ({
        key,
        income: moneyString(value.income),
        expense: moneyString(value.expense),
        netCashFlow: moneyString(value.income - value.expense),
      })),
    };
  }
}
