/** DATE columns are calendar labels, not UTC instants. Keep date arithmetic
 * separate from time-zone conversion so DST cannot shift a transaction's day. */
export type ReportingPeriod = 'WEEKLY' | 'MONTHLY' | 'ANNUAL';
export const DAY_MS = 86_400_000;

export function parseCalendarDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError('Use YYYY-MM-DD.');
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new RangeError('Invalid calendar date.');
  }
  return date;
}
export function calendarIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}
export function shiftCalendarDays(value: string, days: number): string {
  if (!Number.isInteger(days)) throw new RangeError('Days must be an integer.');
  return calendarIso(new Date(parseCalendarDate(value).getTime() + days * DAY_MS));
}
export function daysInCalendarMonth(year: number, month: number): number {
  const result = new Date(0);
  result.setUTCFullYear(year, month, 0);
  return result.getUTCDate();
}
export function calendarDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
export function dateInTimeZone(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const part = (name: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === name)?.value ?? '';
  return `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`;
}

/** Find the first instant of a local day, including midnight DST transitions.
 * The binary search uses calendar dates only. A completely skipped civil date
 * (for example Pacific/Apia 2011-12-30) returns null, not an invented midnight. */
export function startOfZonedDate(value: string, timeZone: string): Date | null {
  const midnight = parseCalendarDate(value).getTime();
  let low = midnight - 2 * DAY_MS;
  let high = midnight + 2 * DAY_MS;
  // Validate the zone before the search; never silently substitute UTC.
  dateInTimeZone(new Date(midnight), timeZone);
  while (low < high) {
    const middle = low + Math.floor((high - low) / 2);
    if (dateInTimeZone(new Date(middle), timeZone) < value) low = middle + 1;
    else high = middle;
  }
  const result = new Date(low);
  return dateInTimeZone(result, timeZone) === value ? result : null;
}
export interface CalendarRange {
  from: string;
  to: string;
  endExclusive: string;
  granularity: 'DAY' | 'MONTH';
  buckets: string[];
}
export function reportingRange(period: ReportingPeriod, anchor: string): CalendarRange {
  const date = parseCalendarDate(anchor);
  const year = date.getUTCFullYear();
  if (year < 1900 || year > 9998) throw new RangeError('Choose a year from 1900 to 9998.');
  let from: string;
  let to: string;
  let granularity: 'DAY' | 'MONTH' = 'DAY';
  if (period === 'WEEKLY') {
    const mondayOffset = (date.getUTCDay() + 6) % 7;
    from = shiftCalendarDays(anchor, -mondayOffset);
    to = shiftCalendarDays(from, 6);
  } else if (period === 'MONTHLY') {
    from = calendarDate(year, date.getUTCMonth() + 1, 1);
    to = calendarDate(
      year,
      date.getUTCMonth() + 1,
      daysInCalendarMonth(year, date.getUTCMonth() + 1),
    );
  } else if (period === 'ANNUAL') {
    from = calendarDate(year, 1, 1);
    to = calendarDate(year, 12, 31);
    granularity = 'MONTH';
  } else {
    throw new RangeError('Unsupported reporting period.');
  }
  const buckets: string[] = [];
  if (granularity === 'MONTH') {
    for (let month = 1; month <= 12; month += 1)
      buckets.push(calendarDate(year, month, 1).slice(0, 7));
  } else {
    for (let day = from; day <= to; day = shiftCalendarDays(day, 1)) buckets.push(day);
  }
  return { from, to, endExclusive: shiftCalendarDays(to, 1), granularity, buckets };
}
export function shiftReportingPeriod(
  period: ReportingPeriod,
  anchor: string,
  direction: -1 | 1,
): string {
  const date = parseCalendarDate(anchor);
  if (period === 'WEEKLY') return shiftCalendarDays(anchor, 7 * direction);
  date.setUTCDate(1);
  if (period === 'MONTHLY') date.setUTCMonth(date.getUTCMonth() + direction);
  else date.setUTCFullYear(date.getUTCFullYear() + direction, 0, 1);
  return calendarIso(date);
}
