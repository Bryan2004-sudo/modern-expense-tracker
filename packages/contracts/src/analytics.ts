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

export const analyticsPeriodQuerySchema = z
  .object({
    period: z.enum(['WEEKLY', 'MONTHLY', 'ANNUAL']).default('MONTHLY'),
    date: isoDateSchema
      .refine(
        (value) => value >= '1900-01-01' && value <= '9998-12-31',
        'Choose a date from 1900 to 9998.',
      )
      .optional(),
  })
  .strict();
export type AnalyticsPeriodQuery = z.infer<typeof analyticsPeriodQuerySchema>;
export interface AnalyticsTrendPointDto {
  key: string;
  income: string;
  expense: string;
  netCashFlow: string;
}
export interface AnalyticsOverviewDto {
  period: 'WEEKLY' | 'MONTHLY' | 'ANNUAL';
  from: string;
  to: string;
  timeZone: string;
  granularity: 'DAY' | 'MONTH';
  currencyCode: string;
  totalIncome: string;
  totalExpense: string;
  netCashFlow: string;
  transactionCount: number;
  categories: SpendingByCategoryPointDto[];
  trend: AnalyticsTrendPointDto[];
}
