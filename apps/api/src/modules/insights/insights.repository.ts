import type { AnalyticsPeriodQuery } from '@expense-tracker/contracts';
import { getPrisma } from '../../infrastructure/database/prisma';
import { aggregateAnalytics } from '../analytics/analytics.repository';
import { AnalyticsService } from '../analytics/analytics.service';
import type { AnalyticsOwner } from '../analytics/analytics.types';
import type { InsightsRepository } from './insights.types';
export class PrismaInsightsRepository implements InsightsRepository {
  private readonly prisma = getPrisma();
  public compare(
    owner: AnalyticsOwner,
    current: AnalyticsPeriodQuery,
    previous: AnalyticsPeriodQuery | null,
  ) {
    // Both periods see one database snapshot, even while a transaction is edited.
    return this.prisma.$transaction(
      async (tx) => {
        const analytics = new AnalyticsService({
          aggregate: (userId, from, to) => aggregateAnalytics(tx, userId, from, to),
        });
        return {
          current: await analytics.overview(owner, current),
          previous: previous ? await analytics.overview(owner, previous) : null,
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
