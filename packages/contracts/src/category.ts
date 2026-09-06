import { z } from 'zod';
import { optionalBooleanQuerySchema, uuidSchema } from './common';

export const CATEGORY_TYPES = ['INCOME', 'EXPENSE'] as const;
export const CATEGORY_SOURCES = ['DEFAULT', 'CUSTOM'] as const;
export const categoryTypeSchema = z.enum(CATEGORY_TYPES);
export const categorySourceSchema = z.enum(CATEGORY_SOURCES);
export type CategoryType = z.infer<typeof categoryTypeSchema>;
export type CategorySource = z.infer<typeof categorySourceSchema>;

export const categoryIdParamsSchema = z.object({ id: uuidSchema });
export type CategoryIdParams = z.infer<typeof categoryIdParamsSchema>;

export const listCategoriesQuerySchema = z.object({
  includeArchived: optionalBooleanQuerySchema,
  type: categoryTypeSchema.optional(),
});
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required.').max(60),
  type: categoryTypeSchema,
});
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    type: categoryTypeSchema.optional(),
    isArchived: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export interface CategoryDto {
  id: string;
  name: string;
  type: CategoryType;
  source: CategorySource;
  isArchived: boolean;
  usageCount: number;
  budgetCount?: number;
  recurringCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeleteCategoryResultDto {
  id: string;
  disposition: 'deleted' | 'archived';
}
