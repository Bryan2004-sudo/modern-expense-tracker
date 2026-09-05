export function currentBudgetMonth(timeZone: string, now = new Date()): string {
  // Use the stored user's zone, not whichever zone the browser happens to use.
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  if (!year || !month) throw new RangeError('Unable to determine the current month.');
  return `${year.padStart(4, '0')}-${month}`;
}

export function budgetMonthLabel(month: string): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00.000Z`));
}

/** Keep all four stored decimals when needed, without Number(value) rounding.
 * Intl formats the integer BigInt; we then insert the exact fractional digits.
 * A tiny overspend such as 0.0001 must not be presented as "0.00 over budget".
 */
export function formatBudgetMoney(value: string, currency: string, locale?: string): string {
  if (!/^-?\d+(?:\.\d{1,4})?$/.test(value)) throw new RangeError('Invalid money value.');
  const [integer, fraction = ''] = value.replace(/^-/, '').split('.');
  const whole = BigInt(integer);
  const negative = value.startsWith('-') && (whole !== 0n || /[1-9]/.test(fraction));
  const digits = fraction.padEnd(2, '0').replace(/0+$/, '').padEnd(2, '0');
  const integerValue = negative ? (whole === 0n ? -0 : -whole) : whole;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: digits.length,
    maximumFractionDigits: digits.length,
  })
    .formatToParts(integerValue)
    .map((part) => (part.type === 'fraction' ? digits : part.value))
    .join('');
}

export function budgetPercentageLabel(value: number): string {
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value)}%`;
}
