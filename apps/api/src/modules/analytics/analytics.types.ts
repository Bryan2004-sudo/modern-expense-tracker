import type { AuthenticatedUserDto } from '@expense-tracker/contracts';
export type AnalyticsOwner = Pick<AuthenticatedUserDto, 'id' | 'baseCurrency' | 'timeZone'>;
export interface AnalyticsGroup {
  occurredOn: Date;
  type: 'INCOME' | 'EXPENSE';
  categoryId: string | null;
  categoryName: string;
  baseCurrencyCode: string;
  amount: string;
  count: number;
}
export interface AnalyticsRepository {
  aggregate(userId: string, start: Date, endExclusive: Date): Promise<AnalyticsGroup[]>;
}
