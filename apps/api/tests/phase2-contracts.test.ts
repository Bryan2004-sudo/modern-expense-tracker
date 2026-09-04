import {
  createBudgetSchema,
  createRecurringTransactionSchema,
  createSavingsGoalSchema,
  listExchangeRatesQuerySchema,
  updateUserPreferencesSchema,
} from '@expense-tracker/contracts';

describe('Phase 2 shared contracts', () => {
  it('normalizes currency codes and comma-separated exchange-rate quotes', () => {
    const result = listExchangeRatesQuerySchema.parse({
      base: 'php',
      quotes: 'usd, eur',
    });

    expect(result).toEqual({ base: 'PHP', quotes: ['USD', 'EUR'] });
  });

  it('accepts a monthly expense budget payload', () => {
    const result = createBudgetSchema.parse({
      categoryId: '8187d953-16b6-40ea-8bfc-b701105c2b0f',
      month: '2026-09',
      amount: '8000',
    });

    expect(result.month).toBe('2026-09');
  });

  it('rejects a malformed weekly recurring schedule', () => {
    const result = createRecurringTransactionSchema.safeParse({
      type: 'EXPENSE',
      amount: '500',
      accountId: '5c563303-3331-4df7-a55b-cd58dd199e5c',
      categoryId: '8187d953-16b6-40ea-8bfc-b701105c2b0f',
      frequency: 'WEEKLY',
      interval: 1,
      startOn: '2026-09-02',
      timeZone: 'Asia/Manila',
    });

    expect(result.success).toBe(false);
  });

  it('accepts a savings goal and IANA time-zone preference', () => {
    expect(
      createSavingsGoalSchema.parse({
        name: 'Emergency Fund',
        targetAmount: '100000',
        currencyCode: 'php',
        targetDate: '2027-12-31',
      }).currencyCode,
    ).toBe('PHP');

    expect(updateUserPreferencesSchema.parse({ timeZone: 'Asia/Manila' })).toEqual({
      timeZone: 'Asia/Manila',
    });
  });
});
