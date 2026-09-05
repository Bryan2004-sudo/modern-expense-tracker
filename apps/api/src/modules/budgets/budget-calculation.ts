/**
 * Ledger values are DECIMAL(..., 4) strings. Integer ten-thousandths avoid both
 * floating-point drift and rounding an aggregate before comparison. BigInts are
 * internal only: public JSON contains decimal strings and a display percentage.
 * No FX lookup belongs here; callers provide saved historical base amounts.
 */
const SCALE = 10_000n;

export function budgetMoneyUnits(value: string): bigint {
  if (!/^-?\d+(?:\.\d{1,4})?$/.test(value)) {
    throw new RangeError('Expected a fixed-point money value with up to four decimals.');
  }
  const negative = value.startsWith('-');
  const [whole, fraction = ''] = (negative ? value.slice(1) : value).split('.');
  const units = BigInt(whole) * SCALE + BigInt(fraction.padEnd(4, '0'));
  return negative ? -units : units;
}

export function formatBudgetUnits(units: bigint): string {
  const magnitude = units < 0n ? -units : units;
  return `${units < 0n ? '-' : ''}${magnitude / SCALE}.${String(magnitude % SCALE).padStart(4, '0')}`;
}

export function calculateBudgetProgress(amount: string, spentAmount: string) {
  const budget = budgetMoneyUnits(amount);
  const spent = budgetMoneyUnits(spentAmount);
  if (budget <= 0n || spent < 0n) {
    throw new RangeError('A budget must be positive and spending cannot be negative.');
  }
  const remaining = budget - spent;
  // Half-up rounding to two percentage decimals; never use this rounded value
  // to decide whether a budget is exceeded (a tiny overspend still matters).
  const percentageHundredths = (spent * 10_000n + budget / 2n) / budget;
  const progressPercentage = Number(percentageHundredths) / 100;
  if (!Number.isFinite(progressPercentage)) throw new RangeError('Percentage is out of range.');
  return {
    spentAmount: formatBudgetUnits(spent),
    remainingAmount: formatBudgetUnits(remaining),
    overBudgetAmount: formatBudgetUnits(remaining < 0n ? -remaining : 0n),
    progressPercentage,
    isOverBudget: remaining < 0n,
  };
}
