import { dateInTimeZone, reportingRange, shiftReportingPeriod } from '@expense-tracker/contracts';
import type { InsightsQuery, SpendingInsightsDto } from '@expense-tracker/contracts';
import type { AnalyticsOwner } from '../analytics/analytics.types';
import type { InsightsRepository } from './insights.types';
import { explainSpending } from './insight-calculation';
export class InsightsService {
  public constructor(
    private readonly repository: InsightsRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}
  public async overview(owner: AnalyticsOwner, query: InsightsQuery): Promise<SpendingInsightsDto> {
    const instant = this.now();
    const today = dateInTimeZone(instant, owner.timeZone);
    const anchor = query.date ?? today;
    const current = { period: query.period, date: anchor };
    const prior = shiftReportingPeriod(query.period, anchor, -1);
    const range = reportingRange(query.period, anchor);
    const previous = prior >= '1900-01-01' ? { period: query.period, date: prior } : null;
    const pair = await this.repository.compare(owner, current, previous);
    if (
      pair.current.from !== range.from ||
      pair.current.to !== range.to ||
      pair.current.currencyCode !== owner.baseCurrency
    ) {
      throw new Error('The insight reporting snapshot did not match the requested period.');
    }
    return explainSpending(pair.current, pair.previous, instant.toISOString(), today);
  }
}
