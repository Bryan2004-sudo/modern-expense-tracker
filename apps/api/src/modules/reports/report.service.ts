import { dateInTimeZone, parseCalendarDate, reportingRange } from '@expense-tracker/contracts';
import type { ExportReportQuery } from '@expense-tracker/contracts';
import { AppError } from '../../shared/errors/app-error';
import { AnalyticsService } from '../analytics/analytics.service';
import type { AnalyticsGroup, AnalyticsOwner } from '../analytics/analytics.types';
import { MAX_REPORT_ROWS } from './report.types';
import type { ReportRepository, ReportRenderer, ReportFile } from './report.types';
export class ReportService {
  private readonly inFlight = new Set<string>();
  public constructor(
    private readonly repository: ReportRepository,
    private readonly renderer: ReportRenderer,
    private readonly now: () => Date = () => new Date(),
  ) {}
  public async export(owner: AnalyticsOwner, query: ExportReportQuery): Promise<ReportFile> {
    if (this.inFlight.has(owner.id))
      throw new AppError(429, 'REPORT_BUSY', 'Wait for your current report to finish.');
    // A small per-process cap protects a free-tier server. It is not a distributed quota.
    if (this.inFlight.size >= 3)
      throw new AppError(503, 'REPORT_BUSY', 'The report service is busy. Please retry shortly.');
    this.inFlight.add(owner.id);
    try {
      const now = this.now();
      const anchor = query.date ?? dateInTimeZone(now, owner.timeZone);
      const range = reportingRange(query.period, anchor);
      const rows = await this.repository.list(
        owner.id,
        parseCalendarDate(range.from),
        parseCalendarDate(range.endExclusive),
        query.includeNotes,
        MAX_REPORT_ROWS + 1,
      );
      if (rows.length > MAX_REPORT_ROWS)
        throw new AppError(
          413,
          'REPORT_TOO_LARGE',
          'More than 10,000 transactions match. Select a month or week; no partial report was exported.',
        );
      if (
        rows.some(
          (row) =>
            row.baseCurrencyCode !== owner.baseCurrency ||
            row.occurredOn < range.from ||
            row.occurredOn > range.to,
        )
      )
        throw new AppError(
          409,
          'REPORT_SNAPSHOT_INVALID',
          'The report contains an inconsistent historical currency or date.',
        );
      // Aggregate the same snapshot we export, not a second independently fetched list.
      // There is no visible-table pagination and no use of current FX rates.
      const groups: AnalyticsGroup[] = rows.flatMap((row) =>
        row.type === 'TRANSFER'
          ? []
          : [
              {
                occurredOn: parseCalendarDate(row.occurredOn),
                type: row.type,
                categoryId: row.categoryId,
                categoryName: row.category || 'Uncategorized',
                baseCurrencyCode: row.baseCurrencyCode,
                amount: row.baseAmount,
                count: 1,
              },
            ],
      );
      const summary = await new AnalyticsService(
        { aggregate: async () => groups },
        () => now,
      ).overview(owner, { period: query.period, date: anchor });
      const result = await this.renderer.render(
        {
          summary,
          transactions: rows,
          generatedAt: now.toISOString(),
          includeNotes: query.includeNotes,
        },
        query.format,
      );
      if (result.bytes.byteLength > 30 * 1024 * 1024)
        throw new AppError(
          413,
          'REPORT_TOO_LARGE',
          'The report exceeds 30 MB. Choose a shorter period.',
        );
      return result;
    } finally {
      this.inFlight.delete(owner.id);
    }
  }
}
