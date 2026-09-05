import {
  budgetMoneyUnits,
  calculateBudgetProgress,
  formatBudgetUnits,
} from '../src/modules/budgets/budget-calculation';
import { budgetMonthRange } from '../src/modules/budgets/budget-period';

describe('exact budget calculations', () => {
  it.each<[string, string, string, string, number, boolean]>([
    ['8000', '0', '8000.0000', '0.0000', 0, false],
    ['8000', '6000', '2000.0000', '0.0000', 75, false],
    ['8000', '8000', '0.0000', '0.0000', 100, false],
    ['8000', '9000', '-1000.0000', '1000.0000', 112.5, true],
  ])(
    'compares budget %s against spending %s',
    (amount, spent, remaining, over, percentage, exceeded) => {
      expect(calculateBudgetProgress(amount, spent)).toMatchObject({
        remainingAmount: remaining,
        overBudgetAmount: over,
        progressPercentage: percentage,
        isOverBudget: exceeded,
      });
    },
  );
  it('does not hide tiny overspending when the display rounds to 100%', () => {
    expect(calculateBudgetProgress('8000', '8000.0001')).toMatchObject({
      progressPercentage: 100,
      isOverBudget: true,
      overBudgetAmount: '0.0001',
    });
  });
  it('keeps large sums and fractional units exact', () => {
    const units = budgetMoneyUnits('999999999999999.9999') + budgetMoneyUnits('0.0001');
    expect(formatBudgetUnits(units)).toBe('1000000000000000.0000');
    expect(calculateBudgetProgress('0.3', '0.3').remainingAmount).toBe('0.0000');
    expect(formatBudgetUnits(budgetMoneyUnits('-0.0001'))).toBe('-0.0001');
  });
  it.each(['0', '-1', '-0'])('rejects non-positive budget %s', (amount) => {
    expect(() => calculateBudgetProgress(amount, '1')).toThrow(RangeError);
  });
  it.each(['NaN', 'Infinity', '1e3', '0.00001', '1,000'])(
    'rejects malformed fixed money %s',
    (amount) => {
      expect(() => budgetMoneyUnits(amount)).toThrow(RangeError);
    },
  );
  it('rejects negative spending', () =>
    expect(() => calculateBudgetProgress('1', '-1')).toThrow(RangeError));
});

describe('calendar budget periods', () => {
  it.each([
    ['2024-02', '2024-03-01'],
    ['2025-02', '2025-03-01'],
    ['2026-12', '2027-01-01'],
    ['0001-01', '0001-02-01'],
  ])('uses date-only month boundaries for %s', (month, nextDate) => {
    const range = budgetMonthRange(month);
    expect(range.start.toISOString()).toBe(`${month}-01T00:00:00.000Z`);
    expect(range.end.toISOString()).toBe(`${nextDate}T00:00:00.000Z`);
  });
  it.each(['2026-00', '2026-13', '2026-9', '0000-01', '2026-09-01'])(
    'rejects invalid month %s',
    (month) => {
      expect(() => budgetMonthRange(month)).toThrow(RangeError);
    },
  );
});
