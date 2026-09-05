import { budgetMonthLabel, currentBudgetMonth, formatBudgetMoney } from './budget-display';

describe('budget presentation', () => {
  it('uses the profile time zone across month boundaries', () => {
    const instant = new Date('2026-09-30T16:01:00Z');
    expect(currentBudgetMonth('Asia/Manila', instant)).toBe('2026-10');
    expect(currentBudgetMonth('UTC', instant)).toBe('2026-09');
    expect(currentBudgetMonth('America/Los_Angeles', instant)).toBe('2026-09');
  });
  it('formats the selected month without a local-day shift', () => {
    expect(budgetMonthLabel('2026-09')).toBe('September 2026');
  });
  it('preserves tiny overspends and large exact money strings', () => {
    expect(formatBudgetMoney('0.0001', 'USD', 'en-US')).toBe('$0.0001');
    expect(formatBudgetMoney('-0.0001', 'USD', 'en-US')).toBe('-$0.0001');
    expect(formatBudgetMoney('999999999999999.9999', 'USD', 'en-US')).toBe(
      '$999,999,999,999,999.9999',
    );
    expect(formatBudgetMoney('8000.0000', 'USD', 'en-US')).toBe('$8,000.00');
  });
});
