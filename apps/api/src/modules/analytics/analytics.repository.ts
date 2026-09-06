import { getPrisma } from '../../infrastructure/database/prisma';
import type { AnalyticsGroup, AnalyticsRepository } from './analytics.types';
export class PrismaAnalyticsRepository implements AnalyticsRepository {
  private readonly prisma = getPrisma();
  public async aggregate(
    userId: string,
    start: Date,
    endExclusive: Date,
  ): Promise<AnalyticsGroup[]> {
    return this.prisma.$transaction(
      async (tx) => {
        const [groups, categories] = await Promise.all([
          tx.transaction.groupBy({
            by: ['occurredOn', 'type', 'categoryId', 'baseCurrencyCode'],
            where: {
              userId,
              type: { in: ['INCOME', 'EXPENSE'] },
              occurredOn: { gte: start, lt: endExclusive },
            },
            _sum: { baseAmount: true },
            _count: { _all: true },
          }),
          tx.category.findMany({ where: { userId }, select: { id: true, name: true } }),
        ]);
        const names = new Map<string, string>(categories.map((item) => [item.id, item.name]));
        // Archiving must not erase history; transfers and opening balances are
        // excluded in SQL. Only persisted historical baseAmount is aggregated.
        return groups.flatMap((row): AnalyticsGroup[] =>
          row.type === 'TRANSFER'
            ? []
            : [
                {
                  occurredOn: row.occurredOn,
                  type: row.type,
                  categoryId: row.categoryId,
                  categoryName: row.categoryId
                    ? (names.get(row.categoryId) ?? 'Uncategorized')
                    : 'Uncategorized',
                  baseCurrencyCode: row.baseCurrencyCode.trim(),
                  amount: row._sum.baseAmount?.toFixed(4) ?? '0.0000',
                  count: row._count._all,
                },
              ],
        );
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
