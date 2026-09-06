import { z } from 'zod';
import { ianaTimeZoneSchema, isoDateSchema, positiveMoneySchema, uuidSchema } from './common';
import { transactionTypeSchema, type TransactionType } from './transaction';

export const RECURRENCE_FREQUENCIES = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const;
export const RECURRING_TRANSACTION_STATUSES = ['ACTIVE', 'PAUSED', 'COMPLETED'] as const;
export const RECURRING_OCCURRENCE_STATUSES = [
  'PENDING',
  'PROCESSING',
  'GENERATED',
  'FAILED',
  'SKIPPED',
] as const;

export const recurrenceFrequencySchema = z.enum(RECURRENCE_FREQUENCIES);
export const recurringTransactionStatusSchema = z.enum(RECURRING_TRANSACTION_STATUSES);
export const recurringOccurrenceStatusSchema = z.enum(RECURRING_OCCURRENCE_STATUSES);

export type RecurrenceFrequency = z.infer<typeof recurrenceFrequencySchema>;
export type RecurringTransactionStatus = z.infer<typeof recurringTransactionStatusSchema>;
export type RecurringOccurrenceStatus = z.infer<typeof recurringOccurrenceStatusSchema>;

export const recurringTransactionIdParamsSchema = z.object({ id: uuidSchema });
export type RecurringTransactionIdParams = z.infer<typeof recurringTransactionIdParamsSchema>;

export const listRecurringTransactionsQuerySchema = z
  .object({
    status: recurringTransactionStatusSchema.optional(),
    page: z.coerce.number().int().min(1).max(1000000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
export type ListRecurringTransactionsQuery = z.infer<typeof listRecurringTransactionsQuerySchema>;

const recurringShape = {
  type: transactionTypeSchema,
  amount: positiveMoneySchema,
  accountId: uuidSchema,
  destinationAccountId: uuidSchema.nullable().optional(),
  categoryId: uuidSchema.nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  frequency: recurrenceFrequencySchema,
  interval: z.coerce.number().int().min(1).max(365).default(1),
  dayOfWeek: z.coerce.number().int().min(1).max(7).nullable().optional(),
  dayOfMonth: z.coerce.number().int().min(1).max(31).nullable().optional(),
  monthOfYear: z.coerce.number().int().min(1).max(12).nullable().optional(),
  startOn: isoDateSchema.refine(
    (value) => value >= '1900-01-01' && value <= '9998-12-31',
    'Choose a start date from 1900 to 9998.',
  ),
  endOn: isoDateSchema.nullable().optional(),
  timeZone: ianaTimeZoneSchema,
};

function addRecurringShapeIssues(
  value: {
    type: TransactionType;
    accountId: string;
    destinationAccountId?: string | null;
    categoryId?: string | null;
    frequency: RecurrenceFrequency;
    dayOfWeek?: number | null;
    dayOfMonth?: number | null;
    monthOfYear?: number | null;
    startOn: string;
    endOn?: string | null;
  },
  context: z.RefinementCtx,
): void {
  if (value.type === 'TRANSFER') {
    if (!value.destinationAccountId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destinationAccountId'],
        message: 'A destination account is required for a recurring transfer.',
      });
    }
    if (value.categoryId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['categoryId'],
        message: 'Recurring transfers cannot have a category.',
      });
    }
    if (value.destinationAccountId === value.accountId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destinationAccountId'],
        message: 'Source and destination accounts must be different.',
      });
    }
  } else {
    if (!value.categoryId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['categoryId'],
        message: 'A category is required for recurring income and expenses.',
      });
    }
    if (value.destinationAccountId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destinationAccountId'],
        message: 'Only recurring transfers can have a destination account.',
      });
    }
  }

  const scheduleFields = {
    dayOfWeek: value.dayOfWeek ?? null,
    dayOfMonth: value.dayOfMonth ?? null,
    monthOfYear: value.monthOfYear ?? null,
  };

  if (value.frequency === 'DAILY') {
    if (Object.values(scheduleFields).some((item) => item !== null)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['frequency'],
        message: 'Daily schedules cannot include weekday, day-of-month, or month fields.',
      });
    }
  }

  if (value.frequency === 'WEEKLY') {
    if (!scheduleFields.dayOfWeek || scheduleFields.dayOfMonth || scheduleFields.monthOfYear) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dayOfWeek'],
        message: 'Weekly schedules require only a weekday from 1 (Monday) to 7 (Sunday).',
      });
    }
  }

  if (value.frequency === 'MONTHLY') {
    if (!scheduleFields.dayOfMonth || scheduleFields.dayOfWeek || scheduleFields.monthOfYear) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dayOfMonth'],
        message: 'Monthly schedules require only a day of month.',
      });
    }
  }

  if (value.frequency === 'YEARLY') {
    if (!scheduleFields.dayOfMonth || !scheduleFields.monthOfYear || scheduleFields.dayOfWeek) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['monthOfYear'],
        message: 'Yearly schedules require a month and day of month.',
      });
    }
  }

  if (value.endOn && value.endOn < value.startOn) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endOn'],
      message: 'The end date cannot be before the start date.',
    });
  }
}

export const createRecurringTransactionSchema = z
  .object(recurringShape)
  .strict()
  .superRefine(addRecurringShapeIssues);
export type CreateRecurringTransactionInput = z.infer<typeof createRecurringTransactionSchema>;

export const updateRecurringTransactionSchema = z
  .object({
    type: transactionTypeSchema.optional(),
    amount: positiveMoneySchema.optional(),
    accountId: uuidSchema.optional(),
    destinationAccountId: uuidSchema.nullable().optional(),
    categoryId: uuidSchema.nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
    frequency: recurrenceFrequencySchema.optional(),
    interval: z.coerce.number().int().min(1).max(365).optional(),
    dayOfWeek: z.coerce.number().int().min(1).max(7).nullable().optional(),
    dayOfMonth: z.coerce.number().int().min(1).max(31).nullable().optional(),
    monthOfYear: z.coerce.number().int().min(1).max(12).nullable().optional(),
    startOn: isoDateSchema.optional(),
    endOn: isoDateSchema.nullable().optional(),
    timeZone: ianaTimeZoneSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');
export type UpdateRecurringTransactionInput = z.infer<typeof updateRecurringTransactionSchema>;

export interface RecurringTransactionDto {
  currencyCode: string;
  accountName: string;
  destinationAccountName: string | null;
  categoryName: string | null;
  nextScheduledOn: string | null;
  lastFailure: string | null;
  id: string;
  type: TransactionType;
  amount: string;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  notes: string | null;
  frequency: RecurrenceFrequency;
  interval: number;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  monthOfYear: number | null;
  startOn: string;
  endOn: string | null;
  nextRunAt: string;
  timeZone: string;
  status: RecurringTransactionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringOccurrenceDto {
  id: string;
  recurringTransactionId: string;
  transactionId: string | null;
  scheduledFor: string;
  status: RecurringOccurrenceStatus;
  attemptCount: number;
  failureCode: string | null;
  failureMessage: string | null;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const recurringOccurrencesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1000000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
export type RecurringOccurrencesQuery = z.infer<typeof recurringOccurrencesQuerySchema>;
export const emptyActionSchema = z.object({}).strict();
export interface RecurringRunResultDto {
  generated: number;
  failed: number;
  skipped: number;
  processed: number;
  hasMore: boolean;
}
