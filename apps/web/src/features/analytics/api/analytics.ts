import type { AnalyticsOverviewDto, ReportingPeriod } from '@expense-tracker/contracts';
import { apiRequest, queryString } from '@/lib/api/http-client';
export function getAnalytics(
  period: ReportingPeriod,
  date: string,
  signal?: AbortSignal,
): Promise<AnalyticsOverviewDto> {
  return apiRequest(`/analytics/overview${queryString({ period, date })}`, { signal });
}
