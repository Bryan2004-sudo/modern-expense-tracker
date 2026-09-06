import { reportingRange, startOfZonedDate } from '@expense-tracker/contracts';
import { nextOccurrence } from '../src/modules/recurring-transactions/recurrence-calculator';
import type { RecurrenceSchedule } from '../src/modules/recurring-transactions/recurrence-calculator';
const base: RecurrenceSchedule = {
  frequency: 'MONTHLY',
  interval: 1,
  startOn: '2026-01-01',
  endOn: null,
  dayOfWeek: null,
  dayOfMonth: 31,
  monthOfYear: null,
  timeZone: 'Asia/Manila',
};
describe('calendar recurrence', () => {
  it.each([
    ['2026-02-01', '2026-02-28'],
    ['2026-03-01', '2026-03-31'],
    ['2026-04-01', '2026-04-30'],
  ])('clamps month-end %s without drift', (from, expected) => {
    expect(nextOccurrence(base, from)?.scheduledFor).toBe(expected);
  });
  it('anchors every two months to the start month', () =>
    expect(nextOccurrence({ ...base, interval: 2 }, '2026-02-01')?.scheduledFor).toBe(
      '2026-03-31',
    ));
  it('supports leap-year yearly schedules', () => {
    const schedule = {
      ...base,
      frequency: 'YEARLY' as const,
      startOn: '2024-01-01',
      monthOfYear: 2,
      dayOfMonth: 29,
    };
    expect(nextOccurrence(schedule, '2025-01-01')?.scheduledFor).toBe('2025-02-28');
    expect(nextOccurrence(schedule, '2028-01-01')?.scheduledFor).toBe('2028-02-29');
  });
  it('respects an inclusive end', () => {
    expect(nextOccurrence({ ...base, endOn: '2026-02-28' }, '2026-02-28')?.scheduledFor).toBe(
      '2026-02-28',
    );
    expect(nextOccurrence({ ...base, endOn: '2026-02-28' }, '2026-03-01')).toBeNull();
  });
  it('uses local midnight over spring DST', () => {
    expect(startOfZonedDate('2026-03-08', 'America/New_York')?.toISOString()).toBe(
      '2026-03-08T05:00:00.000Z',
    );
    expect(startOfZonedDate('2026-03-09', 'America/New_York')?.toISOString()).toBe(
      '2026-03-09T04:00:00.000Z',
    );
  });
  it('does not invent a missing civil date', () =>
    expect(startOfZonedDate('2011-12-30', 'Pacific/Apia')).toBeNull());
  it('uses Monday–Sunday across a year boundary', () =>
    expect(reportingRange('WEEKLY', '2026-01-01')).toMatchObject({
      from: '2025-12-29',
      to: '2026-01-04',
      granularity: 'DAY',
    }));
  it('annual report has twelve monthly buckets', () =>
    expect(reportingRange('ANNUAL', '2026-09-05').buckets).toHaveLength(12));
});
