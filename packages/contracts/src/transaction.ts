import { z } from 'zod';
import { isoDateSchema, positiveMoneySchema, uuidSchema } from './common';
import type { AccountType } from './account';
import type { CategoryType } from './category';

export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE', 'TRANSFER'] as const;
export const transactionTypeSchema = z.enum(TRANSACTION_TYPES);
export type TransactionType = z.infer<typeof transactionTypeSchema>;

export const transactionIdParamsSchema = z.object({ id: uuidSchema });
export type TransactionIdParams = z.infer<typeof transactionIdParamsSchema>;

const transactionShape = {
  type: transactionTypeSchema,
  amount: positiveMoneySchema,
  accountId: uuidSchema,
  destinationAccountId: uuidSchema.nullable().optional(),
  categoryId: uuidSchema.nullable().optional(),
  occurredOn: isoDateSchema,
  notes: z.string().trim().max(500).nullable().optional(),
};

export const createTransactionSchema = z.object(transactionShape).superRefine((value, context) => {
  if (value.type === 'TRANSFER') {
    if (!value.destinationAccountId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destinationAccountId'],
        message: 'A destination account is required for a transfer.',
      });
    }
    if (value.categoryId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['categoryId'],
        message: 'Transfers cannot have a category.',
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
        message: 'A category is required for income and expenses.',
      });
    }
    if (value.destinationAccountId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destinationAccountId'],
        message: 'Only transfers can have a destination account.',
      });
    }
  }
});
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;

export const updateTransactionSchema = z
  .object({
    type: transactionTypeSchema.optional(),
    amount: positiveMoneySchema.optional(),
    accountId: uuidSchema.optional(),
    destinationAccountId: uuidSchema.nullable().optional(),
    categoryId: uuidSchema.nullable().optional(),
    occurredOn: isoDateSchema.optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;

export const listTransactionsQuerySchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    categoryId: uuidSchema.optional(),
    accountId: uuidSchema.optional(),
    type: transactionTypeSchema.optional(),
    minAmount: positiveMoneySchema.optional(),
    maxAmount: positiveMoneySchema.optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.enum(['occurredOn', 'amount', 'createdAt']).default('occurredOn'),
    sortDirection: z.enum(['asc', 'desc']).default('desc'),
  })
  .superRefine((value, context) => {
    if (value.from && value.to && value.from > value.to) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to'],
        message: 'The end date cannot be before the start date.',
      });
    }
    if (value.minAmount && value.maxAmount && Number(value.minAmount) > Number(value.maxAmount)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxAmount'],
        message: 'The maximum amount cannot be below the minimum amount.',
      });
    }
  });
export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;

export interface TransactionAccountDto {
  id: string;
  name: string;
  type: AccountType;
  currencyCode: string;
}

export interface TransactionCategoryDto {
  id: string;
  name: string;
  type: CategoryType;
}

export interface TransactionDto {
  linkedSavingsGoalId?: string | null;
  id: string;
  type: TransactionType;
  amount: string;
  currencyCode: string;
  baseCurrencyCode: string;
  exchangeRateToBase: string;
  baseAmount: string;
  exchangeRateEffectiveOn: string;
  exchangeRateProvider: string;
  destinationAmount: string | null;
  destinationCurrencyCode: string | null;
  destinationExchangeRateToBase: string | null;
  destinationBaseAmount: string | null;
  occurredOn: string;
  notes: string | null;
  account: TransactionAccountDto;
  destinationAccount: TransactionAccountDto | null;
  category: TransactionCategoryDto | null;
  createdAt: string;
  updatedAt: string;
}
