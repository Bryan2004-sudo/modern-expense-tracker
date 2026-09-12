import { z } from 'zod';
import { analyticsPeriodQuerySchema } from './analytics';
import type { AnalyticsOverviewDto, AnalyticsPeriodQuery } from './analytics';
import { isoDateSchema, positiveMoneySchema } from './common';
export const exportReportQuerySchema = analyticsPeriodQuerySchema
  .extend({
    format: z.enum(['PDF', 'XLSX']),
    includeNotes: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
  })
  .strict();
export type ExportReportQuery = z.infer<typeof exportReportQuerySchema>;
export const insightsQuerySchema = analyticsPeriodQuerySchema;
export type InsightsQuery = AnalyticsPeriodQuery;
export interface SpendingInsightDto {
  code: 'EMPTY' | 'NET' | 'COMPARISON' | 'TOP_CATEGORY';
  title: string;
  explanation: string;
  tone: 'neutral' | 'positive' | 'caution';
}
export interface SpendingInsightsDto {
  method: 'RULE_BASED';
  generatedAt: string;
  current: AnalyticsOverviewDto;
  previous: AnalyticsOverviewDto | null;
  expenseDifference: string | null;
  expenseChangePercentage: string | null;
  comparisonNotice: string;
  insights: SpendingInsightDto[];
}
// Drafts are suggestions, NOT valid create requests. No owner or resource IDs
// are accepted: accounts/categories must be selected in the existing form.
export const transactionDraftSchema = z
  .object({
    source: z.enum(['ASSISTANT', 'RECEIPT']),
    type: z.enum(['EXPENSE', 'INCOME']).default('EXPENSE'),
    amount: positiveMoneySchema.optional(),
    currencyCode: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    occurredOn: isoDateSchema.optional(),
    notes: z.string().max(500).optional(),
    warnings: z.array(z.string().max(300)).max(10).default([]),
  })
  .strict();
export type TransactionDraft = z.infer<typeof transactionDraftSchema>;
