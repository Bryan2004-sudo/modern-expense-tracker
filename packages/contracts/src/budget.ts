import { z } from 'zod';
import { positiveMoneySchema, uuidSchema, yearMonthSchema } from './common';
import type { CategoryType } from './category';

// PostgreSQL and our four-digit calendar UI use AD years 0001–9999.
export const budgetMonthSchema = yearMonthSchema.refine(
  (value) => Number(value.slice(0, 4)) >= 1,
  'Use a year between 0001 and 9999.',
);
export const budgetIdParamsSchema = z.object({ id: uuidSchema }).strict();
export type BudgetIdParams = z.infer<typeof budgetIdParamsSchema>;

// Require an explicit month: the client chooses the user's local month.
export const listBudgetsQuerySchema = z.object({ month: budgetMonthSchema }).strict();
export type ListBudgetsQuery = z.infer<typeof listBudgetsQuerySchema>;

// Ownership and currency always come from the authenticated local user.
export const createBudgetSchema = z
  .object({
    categoryId: uuidSchema,
    month: budgetMonthSchema,
    amount: positiveMoneySchema,
  })
  .strict();
export type CreateBudgetInput = z.infer<typeof createBudgetSchema>;

// Category and month are immutable. Delete and recreate a plan to move it.
export const updateBudgetSchema = z.object({ amount: positiveMoneySchema }).strict();
export type UpdateBudgetInput = z.infer<typeof updateBudgetSchema>;

export interface BudgetCategoryDto {
  id: string;
  name: string;
  type: CategoryType;
  isArchived: boolean;
}

export interface BudgetDto {
  id: string;
  category: BudgetCategoryDto;
  monthStart: string;
  amount: string;
  currencyCode: string;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetProgressDto extends BudgetDto {
  spentAmount: string;
  remainingAmount: string;
  overBudgetAmount: string;
  progressPercentage: number;
  isOverBudget: boolean;
}

export interface BudgetSummaryDto {
  month: string;
  currencyCode: string;
  totalBudget: string;
  /** Spending in budgeted categories only, not all spending in the month. */
  totalSpent: string;
  totalRemaining: string;
  /** Sum of positive category overspends; unused limits never offset alerts. */
  totalOverBudget: string;
  overBudgetCount: number;
  items: BudgetProgressDto[];
}

export interface DeleteBudgetResultDto {
  id: string;
}
