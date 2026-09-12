import { getPrisma } from '../../infrastructure/database/prisma';
import type { ReportRepository, ReportTransaction } from './report.types';
export class PrismaReportRepository implements ReportRepository {
  private readonly prisma = getPrisma();
  public list(
    userId: string,
    from: Date,
    endExclusive: Date,
    includeNotes: boolean,
    limit: number,
  ): Promise<ReportTransaction[]> {
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.transaction.findMany({
          where: { userId, occurredOn: { gte: from, lt: endExclusive } },
          orderBy: [{ occurredOn: 'asc' }, { id: 'asc' }],
          take: limit,
          select: {
            id: true,
            occurredOn: true,
            type: true,
            amount: true,
            currencyCode: true,
            baseAmount: true,
            baseCurrencyCode: true,
            exchangeRateToBase: true,
            exchangeRateEffectiveOn: true,
            exchangeRateProvider: true,
            destinationAmount: true,
            destinationCurrencyCode: true,
            destinationBaseAmount: true,
            destinationExchangeRateToBase: true,
            categoryId: true,
            notes: includeNotes,
            account: { select: { name: true } },
            category: { select: { name: true } },
            destinationAccount: { select: { name: true } },
          },
        });
        return rows.map((row) => ({
          id: row.id,
          occurredOn: row.occurredOn.toISOString().slice(0, 10),
          type: row.type,
          account: row.account.name,
          categoryId: row.categoryId,
          category: row.category?.name ?? '',
          amount: row.amount.toFixed(4),
          currencyCode: row.currencyCode.trim(),
          baseAmount: row.baseAmount.toFixed(4),
          baseCurrencyCode: row.baseCurrencyCode.trim(),
          exchangeRate: row.exchangeRateToBase.toFixed(12),
          rateDate: row.exchangeRateEffectiveOn.toISOString().slice(0, 10),
          provider: row.exchangeRateProvider,
          destinationAccount: row.destinationAccount?.name ?? '',
          destinationAmount: row.destinationAmount?.toFixed(4) ?? '',
          destinationCurrencyCode: row.destinationCurrencyCode?.trim() ?? '',
          destinationBaseAmount: row.destinationBaseAmount?.toFixed(4) ?? '',
          destinationExchangeRate: row.destinationExchangeRateToBase?.toFixed(12) ?? '',
          notes: includeNotes ? row.notes : null,
        }));
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
