import {
  calendarDate,
  calendarIso,
  daysInCalendarMonth,
  parseCalendarDate,
  shiftCalendarDays,
  startOfZonedDate,
} from '@expense-tracker/contracts';
import type { RecurrenceFrequency } from '@expense-tracker/contracts';
export interface RecurrenceSchedule {
  frequency: RecurrenceFrequency;
  interval: number;
  startOn: string;
  endOn: string | null;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  monthOfYear: number | null;
  timeZone: string;
}
export interface ScheduledOccurrence {
  scheduledFor: string;
  at: Date;
}
function monthCandidate(year: number, monthIndex: number, requestedDay: number): string {
  const absolute = year * 12 + monthIndex;
  const targetYear = Math.floor(absolute / 12);
  const targetMonth = (absolute % 12) + 1;
  return calendarDate(
    targetYear,
    targetMonth,
    Math.min(requestedDay, daysInCalendarMonth(targetYear, targetMonth)),
  );
}
/** Every-N is anchored to startOn's calendar period, not the last run's
 * clamped date. Jan 31 -> Feb 28 -> Mar 31 therefore never drifts to Mar 28. */
export function nextOccurrence(
  schedule: RecurrenceSchedule,
  notBefore: string,
): ScheduledOccurrence | null {
  if (!Number.isInteger(schedule.interval) || schedule.interval < 1 || schedule.interval > 365)
    throw new RangeError('Invalid recurrence interval.');
  const start = parseCalendarDate(schedule.startOn);
  const cutoff = schedule.startOn > notBefore ? schedule.startOn : notBefore;
  const cut = parseCalendarDate(cutoff);
  const startYear = start.getUTCFullYear();
  if (startYear < 1900 || startYear > 9998) throw new RangeError('Invalid recurrence start year.');
  const maximum = schedule.endOn && schedule.endOn < '9998-12-31' ? schedule.endOn : '9998-12-31';
  let first = schedule.startOn;
  let index = 0;
  const stepDays = schedule.frequency === 'WEEKLY' ? schedule.interval * 7 : schedule.interval;
  if (schedule.frequency === 'WEEKLY') {
    if (!schedule.dayOfWeek || schedule.dayOfWeek < 1 || schedule.dayOfWeek > 7)
      throw new RangeError('Choose a weekday.');
    const currentWeekday = ((start.getUTCDay() + 6) % 7) + 1;
    first = shiftCalendarDays(first, (schedule.dayOfWeek - currentWeekday + 7) % 7);
  }
  if (schedule.frequency === 'DAILY' || schedule.frequency === 'WEEKLY') {
    const difference = (cut.getTime() - parseCalendarDate(first).getTime()) / 86_400_000;
    index = Math.max(0, Math.ceil(difference / stepDays));
  } else if (schedule.frequency === 'MONTHLY') {
    if (!schedule.dayOfMonth || schedule.dayOfMonth < 1 || schedule.dayOfMonth > 31)
      throw new RangeError('Choose a day of month.');
    const months =
      (cut.getUTCFullYear() - startYear) * 12 + cut.getUTCMonth() - start.getUTCMonth();
    index = Math.max(0, Math.floor(months / schedule.interval));
  } else if (schedule.frequency === 'YEARLY') {
    if (
      !schedule.dayOfMonth ||
      !schedule.monthOfYear ||
      schedule.monthOfYear < 1 ||
      schedule.monthOfYear > 12 ||
      schedule.dayOfMonth < 1 ||
      schedule.dayOfMonth > 31
    )
      throw new RangeError('Choose a month and day.');
    index = Math.max(0, Math.floor((cut.getUTCFullYear() - startYear) / schedule.interval));
  } else {
    throw new RangeError('Unsupported recurrence frequency.');
  }

  // Only a handful of candidates should be needed: a cutoff adjustment and
  // possibly a civil day skipped by a time-zone transition. Bound the search.
  for (let attempts = 0; attempts < 8; attempts += 1, index += 1) {
    let candidate: string;
    if (schedule.frequency === 'DAILY' || schedule.frequency === 'WEEKLY')
      candidate = shiftCalendarDays(first, index * stepDays);
    else if (schedule.frequency === 'MONTHLY')
      candidate = monthCandidate(
        startYear,
        start.getUTCMonth() + index * schedule.interval,
        schedule.dayOfMonth as number,
      );
    else
      candidate = monthCandidate(
        startYear + index * schedule.interval,
        (schedule.monthOfYear as number) - 1,
        schedule.dayOfMonth as number,
      );
    if (candidate.length !== 10 || candidate > maximum) return null;
    if (candidate < cutoff) continue;
    const at = startOfZonedDate(candidate, schedule.timeZone);
    if (at) return { scheduledFor: calendarIso(parseCalendarDate(candidate)), at };
  }
  throw new RangeError('Unable to resolve the next local recurrence date.');
}
