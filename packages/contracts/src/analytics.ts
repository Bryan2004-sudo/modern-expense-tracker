import { z } from 'zod';
import { isoDateSchema } from './common';

export const analyticsRangeQuerySchema = z
  .object({
    from: isoDateSchema,
    to: isoDateSchema,
  })
  .superRefine((value, context) => {
    if (value.from > value.to) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to'],
        message: 'The end date cannot be before the start date.',
      });
    }
  });
export type AnalyticsRangeQuery = z.infer<typeof analyticsRangeQuerySchema>;

export interface SpendingByCategoryPointDto {
  categoryId: string;
  categoryName: string;
  amount: string;
  percentage: number;
}

export interface SpendingByCategoryDto {
  currencyCode: string;
  from: string;
  to: string;
  totalExpense: string;
  points: SpendingByCategoryPointDto[];
}

export interface MonthlyTrendPointDto {
  month: string;
  income: string;
  expense: string;
  netCashFlow: string;
}

export interface MonthlyTrendDto {
  currencyCode: string;
  from: string;
  to: string;
  points: MonthlyTrendPointDto[];
}
