import type { AnalyticsGroup, AnalyticsRepository } from '../src/modules/analytics/analytics.types';
import { AnalyticsService } from '../src/modules/analytics/analytics.service';
const owner = { id: 'owner-a', baseCurrency: 'PHP', timeZone: 'Asia/Manila' };
const group = (patch: Partial<AnalyticsGroup> = {}): AnalyticsGroup => ({
  occurredOn: new Date('2026-09-01T00:00:00Z'),
  type: 'EXPENSE',
  categoryId: 'food',
  categoryName: 'Food',
  baseCurrencyCode: 'PHP',
  amount: '570.0000',
  count: 1,
  ...patch,
});
function setup(rows: AnalyticsGroup[]) {
  const repository: jest.Mocked<AnalyticsRepository> = {
    aggregate: jest.fn().mockResolvedValue(rows),
  };
  return {
    repository,
    service: new AnalyticsService(repository, () => new Date('2026-09-30T16:00:00Z')),
  };
}
describe('analytics service', () => {
  it('sums saved base values and zero-fills month days', async () => {
    const { service, repository } = setup([group(), group({ type: 'INCOME', amount: '1000' })]);
    const report = await service.overview(owner, { period: 'MONTHLY', date: '2026-09-05' });
    expect(report.totalExpense).toBe('570.0000');
    expect(report.netCashFlow).toBe('430.0000');
    expect(report.trend).toHaveLength(30);
    expect(report.trend[1]).toMatchObject({ expense: '0.0000', income: '0.0000' });
    expect(repository.aggregate).toHaveBeenCalledWith(
      owner.id,
      new Date('2026-09-01'),
      new Date('2026-10-01'),
    );
  });
  it('keeps categories separate and ordered by actual spending', async () => {
    const { service } = setup([
      group({ amount: '200' }),
      group({ categoryId: 'rent', categoryName: 'Rent', amount: '800' }),
    ]);
    expect(
      (await service.overview(owner, { period: 'ANNUAL', date: '2026-01-01' })).categories.map(
        (row) => row.percentage,
      ),
    ).toEqual([80, 20]);
  });
  it('empty means zero transactions, not demo data', async () =>
    expect(
      await setup([]).service.overview(owner, { period: 'WEEKLY', date: '2026-09-01' }),
    ).toMatchObject({
      totalIncome: '0.0000',
      totalExpense: '0.0000',
      transactionCount: 0,
      categories: [],
    }));
  it('uses the current date in the owner zone', async () =>
    expect((await setup([]).service.overview(owner, { period: 'MONTHLY' })).from).toBe(
      '2026-10-01',
    ));
  it('rejects incompatible historical currency', async () =>
    expect(
      setup([group({ baseCurrencyCode: 'USD' })]).service.overview(owner, {
        period: 'MONTHLY',
        date: '2026-09-01',
      }),
    ).rejects.toMatchObject({ code: 'ANALYTICS_CURRENCY_MISMATCH' }));
});
