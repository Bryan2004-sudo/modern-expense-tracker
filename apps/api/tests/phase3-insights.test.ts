import type { AnalyticsOverviewDto } from '@expense-tracker/contracts';
import { explainSpending, changePercent } from '../src/modules/insights/insight-calculation';
import { InsightsService } from '../src/modules/insights/insights.service';
const overview = (overrides: Partial<AnalyticsOverviewDto> = {}): AnalyticsOverviewDto => ({
  period: 'MONTHLY',
  from: '2026-09-01',
  to: '2026-09-30',
  granularity: 'DAY',
  timeZone: 'Asia/Manila',
  currencyCode: 'PHP',
  totalIncome: '20000.0000',
  totalExpense: '12000.0000',
  netCashFlow: '8000.0000',
  transactionCount: 2,
  categories: [],
  trend: [],
  ...overrides,
});
describe('rule-based insights', () => {
  it('calculates an exact percentage rather than inventing a narrative', () => {
    const result = explainSpending(
      overview(),
      overview({ from: '2026-08-01', to: '2026-08-31', totalExpense: '10000.0000' }),
      '2026-09-08T00:00:00Z',
      '2026-09-08',
    );
    expect(result.expenseDifference).toBe('2000.0000');
    expect(result.expenseChangePercentage).toBe('20.00');
    expect(result.method).toBe('RULE_BASED');
    expect(result.comparisonNotice).toContain('not yet complete');
  });
  it('does not invent a percentage against zero', () =>
    expect(changePercent(12000n, 0n)).toBeNull());
  it('retains sign without negative zero', () => {
    expect(changePercent(-5000n, 10000n)).toBe('-50.00');
    expect(changePercent(-1n, 10000000n)).toBe('0.00');
  });
  it('does not call an empty ledger a saving success', () => {
    const result = explainSpending(
      overview({
        transactionCount: 0,
        totalIncome: '0.0000',
        totalExpense: '0.0000',
        netCashFlow: '0.0000',
      }),
      null,
      '2026-09-08T00:00:00Z',
      '2026-09-08',
    );
    expect(result.insights.map((row) => row.code)).toEqual(['EMPTY']);
    expect(result.insights[0].explanation).toContain('does not establish');
  });
  it('forwards authenticated owner and local month to persistence', async () => {
    const compare = jest.fn().mockResolvedValue({
      current: overview({ from: '2026-10-01', to: '2026-10-31' }),
      previous: overview(),
    });
    const owner = { id: 'owner-a', baseCurrency: 'PHP', timeZone: 'Asia/Manila' };
    await new InsightsService({ compare }, () => new Date('2026-09-30T18:00:00Z')).overview(owner, {
      period: 'MONTHLY',
    });
    expect(compare).toHaveBeenCalledWith(
      owner,
      { period: 'MONTHLY', date: '2026-10-01' },
      { period: 'MONTHLY', date: '2026-09-01' },
    );
  });
});
