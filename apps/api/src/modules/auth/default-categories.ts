import type { CategoryType } from '@expense-tracker/contracts';

export interface DefaultCategoryDefinition {
  name: string;
  type: CategoryType;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategoryDefinition[] = [
  { name: 'Salary', type: 'INCOME' },
  { name: 'Allowance', type: 'INCOME' },
  { name: 'Freelance', type: 'INCOME' },
  { name: 'Gifts', type: 'INCOME' },
  { name: 'Other Income', type: 'INCOME' },
  { name: 'Food and Dining', type: 'EXPENSE' },
  { name: 'Transportation', type: 'EXPENSE' },
  { name: 'Housing', type: 'EXPENSE' },
  { name: 'Utilities', type: 'EXPENSE' },
  { name: 'Health', type: 'EXPENSE' },
  { name: 'Education', type: 'EXPENSE' },
  { name: 'Shopping', type: 'EXPENSE' },
  { name: 'Entertainment', type: 'EXPENSE' },
  { name: 'Other Expense', type: 'EXPENSE' },
] as const;
