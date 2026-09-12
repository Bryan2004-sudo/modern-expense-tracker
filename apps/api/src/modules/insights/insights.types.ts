import type { AnalyticsOverviewDto, AnalyticsPeriodQuery } from '@expense-tracker/contracts';
import type { AnalyticsOwner } from '../analytics/analytics.types';
export interface InsightsRepository {
  compare(
    owner: AnalyticsOwner,
    current: AnalyticsPeriodQuery,
    previous: AnalyticsPeriodQuery | null,
  ): Promise<{
    current: AnalyticsOverviewDto;
    previous: AnalyticsOverviewDto | null;
  }>;
}
