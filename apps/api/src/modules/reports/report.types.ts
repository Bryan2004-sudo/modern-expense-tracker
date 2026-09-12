import type { AnalyticsOverviewDto } from '@expense-tracker/contracts';
export const MAX_REPORT_ROWS = 10000;
export interface ReportTransaction {
  id: string;
  occurredOn: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  account: string;
  categoryId: string | null;
  category: string;
  amount: string;
  currencyCode: string;
  baseAmount: string;
  baseCurrencyCode: string;
  exchangeRate: string;
  rateDate: string;
  provider: string;
  destinationAccount: string;
  destinationAmount: string;
  destinationCurrencyCode: string;
  destinationBaseAmount: string;
  destinationExchangeRate: string;
  notes: string | null;
}
export interface ReportRepository {
  list(
    userId: string,
    from: Date,
    endExclusive: Date,
    includeNotes: boolean,
    limit: number,
  ): Promise<ReportTransaction[]>;
}
export interface ReportSnapshot {
  summary: AnalyticsOverviewDto;
  transactions: ReportTransaction[];
  generatedAt: string;
  includeNotes: boolean;
}
export interface ReportFile {
  bytes: Buffer;
  mime: string;
  filename: string;
}
export interface ReportRenderer {
  render(snapshot: ReportSnapshot, format: 'PDF' | 'XLSX'): Promise<ReportFile>;
}
