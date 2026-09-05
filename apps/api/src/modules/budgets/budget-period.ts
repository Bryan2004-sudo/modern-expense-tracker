/** occurredOn is a PostgreSQL DATE, not a timestamp. Use a half-open date range
 * [first of month, first of next month); never filter on createdAt or today's FX.
 */
export function budgetMonthRange(month: string): { start: Date; end: Date } {
  if (!/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new RangeError('Use a valid calendar month in YYYY-MM format.');
  }
  const start = new Date(`${month}-01T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { start, end };
}
