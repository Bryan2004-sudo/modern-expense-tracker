import { z } from 'zod';
import { positiveMoneySchema, uuidSchema, yearMonthSchema } from './common';
import type { CategoryType } from './category';

export const budgetIdParamsSchema = z.object({ id: uuidSchema });
export type BudgetIdParams = z.infer<typeof budgetIdParamsSchema>;

export const listBudgetsQuerySchema = z.object({
  month: yearMonthSchema,
});
export type ListBudgetsQuery = z.infer<typeof listBudgetsQuerySchema>;

export const createBudgetSchema = z.object({
  categoryId: uuidSchema,
  month: yearMonthSchema,
  amount: positiveMoneySchema,
});
export type CreateBudgetInput = z.infer<typeof createBudgetSchema>;

export const updateBudgetSchema = z
  .object({
    amount: positiveMoneySchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');
export type UpdateBudgetInput = z.infer<typeof updateBudgetSchema>;

export interface BudgetCategoryDto {
  id: string;
  name: string;
  type: CategoryType;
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
  totalSpent: string;
  totalRemaining: string;
  totalOverBudget: string;
  overBudgetCount: number;
  items: BudgetProgressDto[];
}
