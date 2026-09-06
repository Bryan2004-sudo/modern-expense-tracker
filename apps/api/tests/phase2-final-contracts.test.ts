import {
  analyticsPeriodQuerySchema,
  createRecurringTransactionSchema,
  updateRecurringTransactionSchema,
  createSavingsGoalSchema,
  updateSavingsGoalSchema,
  createSavingsContributionSchema,
  linkSavingsTransferSchema,
  updateUserPreferencesSchema,
  listRecurringTransactionsQuerySchema,
} from '@expense-tracker/contracts';
const id = '11111111-1111-4111-8111-111111111111';
const recurring = {
  type: 'EXPENSE',
  amount: '500',
  accountId: id,
  categoryId: id,
  frequency: 'MONTHLY',
  interval: 1,
  dayOfMonth: 31,
  timeZone: 'Asia/Manila',
  startOn: '2026-09-01',
};
describe('remaining Phase 2 request validation', () => {
  it('validates the monthly recurrence', () =>
    expect(createRecurringTransactionSchema.parse(recurring)).toMatchObject({
      dayOfMonth: 31,
      amount: '500',
    }));
  it.each([
    { dayOfMonth: 0 },
    { interval: 0 },
    { timeZone: 'not-a-zone' },
    { endOn: '2026-08-31' },
    { type: 'TRANSFER', destinationAccountId: id },
    { frequency: 'DAILY' },
    { amount: '0' },
  ])('rejects invalid recurrence shape %p', (change) =>
    expect(createRecurringTransactionSchema.safeParse({ ...recurring, ...change }).success).toBe(
      false,
    ),
  );
  it('rejects caller-selected owner and status on create', () =>
    expect(
      createRecurringTransactionSchema.safeParse({ ...recurring, userId: id, status: 'COMPLETED' })
        .success,
    ).toBe(false));
  it('requires a nonempty recurrence patch', () =>
    expect(updateRecurringTransactionSchema.safeParse({}).success).toBe(false));
  it('bounds occurrence/list pagination', () => {
    expect(listRecurringTransactionsQuerySchema.parse({})).toMatchObject({ page: 1, pageSize: 20 });
    expect(listRecurringTransactionsQuerySchema.safeParse({ pageSize: 100000 }).success).toBe(
      false,
    );
  });
  it.each(['WEEKLY', 'MONTHLY', 'ANNUAL'])('accepts reporting period %s', (period) =>
    expect(analyticsPeriodQuerySchema.parse({ period, date: '2026-09-05' }).period).toBe(period),
  );
  it('rejects an impossible date and arbitrary groupings', () => {
    expect(analyticsPeriodQuerySchema.safeParse({ date: '2026-02-30' }).success).toBe(false);
    expect(analyticsPeriodQuerySchema.safeParse({ period: 'HOURLY' }).success).toBe(false);
  });
  it('requires a positive savings target', () =>
    expect(
      createSavingsGoalSchema.safeParse({ name: 'Laptop', targetAmount: '0', currencyCode: 'PHP' })
        .success,
    ).toBe(false));
  it('rejects goal-currency changes and forged conversion snapshots', () => {
    expect(updateSavingsGoalSchema.safeParse({ currencyCode: 'USD' }).success).toBe(false);
    expect(
      createSavingsContributionSchema.safeParse({
        sourceAmount: '100',
        sourceCurrencyCode: 'PHP',
        contributedOn: '2026-09-01',
        amount: '1000000',
      }).success,
    ).toBe(false);
  });
  it('transfer link accepts only the transaction identifier', () => {
    expect(linkSavingsTransferSchema.parse({ transactionId: id })).toEqual({ transactionId: id });
    expect(linkSavingsTransferSchema.safeParse({ transactionId: id, amount: '999' }).success).toBe(
      false,
    );
  });
  it('validates profile zone instead of silently substituting UTC', () => {
    expect(updateUserPreferencesSchema.safeParse({ timeZone: 'Asia/Manila' }).success).toBe(true);
    expect(updateUserPreferencesSchema.safeParse({ timeZone: 'Philippines' }).success).toBe(false);
  });
});
