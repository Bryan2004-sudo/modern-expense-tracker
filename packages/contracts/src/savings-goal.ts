import { z } from 'zod';
import { currencyCodeSchema, isoDateSchema, positiveMoneySchema, uuidSchema } from './common';

export const savingsGoalIdParamsSchema = z.object({ id: uuidSchema });
export type SavingsGoalIdParams = z.infer<typeof savingsGoalIdParamsSchema>;

export const savingsContributionIdParamsSchema = z.object({
  id: uuidSchema,
  contributionId: uuidSchema,
});
export type SavingsContributionIdParams = z.infer<typeof savingsContributionIdParamsSchema>;

export const listSavingsGoalsQuerySchema = z.object({
  includeArchived: z
    .preprocess((value) => {
      if (value === undefined) return false;
      if (value === true || value === 'true') return true;
      if (value === false || value === 'false') return false;
      return value;
    }, z.boolean())
    .default(false),
});
export type ListSavingsGoalsQuery = z.infer<typeof listSavingsGoalsQuerySchema>;

export const createSavingsGoalSchema = z
  .object({
    name: z.string().trim().min(1, 'Goal name is required.').max(100),
    targetAmount: positiveMoneySchema,
    currencyCode: currencyCodeSchema,
    targetDate: isoDateSchema.nullable().optional(),
  })
  .strict();
export type CreateSavingsGoalInput = z.infer<typeof createSavingsGoalSchema>;

export const updateSavingsGoalSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    targetAmount: positiveMoneySchema.optional(),
    targetDate: isoDateSchema.nullable().optional(),
    isArchived: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');
export type UpdateSavingsGoalInput = z.infer<typeof updateSavingsGoalSchema>;

export const createSavingsContributionSchema = z
  .object({
    accountId: uuidSchema.nullable().optional(),
    transactionId: uuidSchema.nullable().optional(),
    sourceAmount: positiveMoneySchema,
    sourceCurrencyCode: currencyCodeSchema,
    contributedOn: isoDateSchema,
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .strict();
export type CreateSavingsContributionInput = z.infer<typeof createSavingsContributionSchema>;

export interface SavingsGoalContributionDto {
  id: string;
  savingsGoalId: string;
  accountId: string | null;
  transactionId: string | null;
  sourceAmount: string;
  sourceCurrencyCode: string;
  amount: string;
  goalCurrencyCode: string;
  exchangeRateToGoal: string;
  exchangeRateEffectiveOn: string;
  exchangeRateProvider: string;
  contributedOn: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavingsGoalDto {
  id: string;
  name: string;
  targetAmount: string;
  currentAmount: string;
  remainingAmount: string;
  progressPercentage: number;
  currencyCode: string;
  targetDate: string | null;
  isCompleted: boolean;
  isArchived: boolean;
  contributionCount: number;
  createdAt: string;
  updatedAt: string;
}

// Linking is a separate request: the server derives all financial values from
// the existing transfer. It never accepts a client-supplied converted amount.
export const linkSavingsTransferSchema = z.object({ transactionId: uuidSchema }).strict();
export type LinkSavingsTransferInput = z.infer<typeof linkSavingsTransferSchema>;
export const savingsHistoryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1000000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
export type SavingsHistoryQuery = z.infer<typeof savingsHistoryQuerySchema>;
export interface EligibleSavingsTransferDto {
  id: string;
  accountName: string;
  destinationAccountName: string;
  destinationAmount: string;
  destinationCurrencyCode: string;
  occurredOn: string;
}
