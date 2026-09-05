import type { CurrencyConversionRequest } from '@/features/currencies/api/currencies';

export const queryKeys = {
  profile: ['profile'] as const,
  budgets: ['budgets'] as const,
  budgetSummary: (uid: string, month: string) => ['budgets', uid, month] as const,
  accounts: (includeArchived: boolean) => ['accounts', { includeArchived }] as const,
  categories: (includeArchived: boolean, type?: string) =>
    ['categories', { includeArchived, type }] as const,
  transactions: (filters: object) => ['transactions', filters] as const,
  dashboard: ['dashboard'] as const,
  currencies: ['currencies'] as const,
  currencyConversion: (input: CurrencyConversionRequest | null) =>
    ['currency-conversion', input] as const,
};
