/** Exact four-decimal arithmetic for reports and goals. Chart coordinates may
 * use Number, but balances, sums, and stored money never do. */
const SCALE = 10_000n;
export function moneyUnits(value: string): bigint {
  if (!/^-?\d+(?:\.\d{1,4})?$/.test(value))
    throw new RangeError('Expected a four-decimal money string.');
  const negative = value.startsWith('-');
  const [whole, fraction = ''] = value.replace(/^-/, '').split('.');
  const units = BigInt(whole) * SCALE + BigInt(fraction.padEnd(4, '0'));
  return negative ? -units : units;
}
export function moneyString(units: bigint): string {
  const absolute = units < 0n ? -units : units;
  return `${units < 0n ? '-' : ''}${absolute / SCALE}.${String(absolute % SCALE).padStart(4, '0')}`;
}
export function positiveMoney(value: string): string {
  const units = moneyUnits(value);
  if (units <= 0n || units > 9_999_999_999_999_999_999n)
    throw new RangeError('Money must be positive and fit DECIMAL(19,4).');
  return moneyString(units);
}
export function percentage(numerator: bigint, denominator: bigint): number {
  if (numerator < 0n || denominator <= 0n) throw new RangeError('Invalid progress ratio.');
  return Number((numerator * 10_000n + denominator / 2n) / denominator) / 100;
}
export function savingsProgress(target: string, contributions: readonly string[]) {
  const targetUnits = moneyUnits(positiveMoney(target));
  const current = contributions.reduce((sum, amount) => {
    const units = moneyUnits(amount);
    if (units < 0n) throw new RangeError('Contributions cannot be negative.');
    return sum + units;
  }, 0n);
  return {
    currentAmount: moneyString(current),
    remainingAmount: moneyString(targetUnits > current ? targetUnits - current : 0n),
    progressPercentage: percentage(current, targetUnits),
    isCompleted: current >= targetUnits,
  };
}
