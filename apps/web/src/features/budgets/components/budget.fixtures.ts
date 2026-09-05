import type { BudgetProgressDto, BudgetSummaryDto, CategoryDto } from '@expense-tracker/contracts';

export const foodCategory: CategoryDto = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Food and Dining',
  type: 'EXPENSE',
  source: 'DEFAULT',
  isArchived: false,
  usageCount: 1,
  budgetCount: 1,
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
};
export const foodBudget: BudgetProgressDto = {
  id: '22222222-2222-4222-8222-222222222222',
  category: { id: foodCategory.id, name: foodCategory.name, type: 'EXPENSE', isArchived: false },
  monthStart: '2026-09-01',
  amount: '8000.0000',
  currencyCode: 'PHP',
  spentAmount: '6000.0000',
  remainingAmount: '2000.0000',
  overBudgetAmount: '0.0000',
  progressPercentage: 75,
  isOverBudget: false,
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
};
export function summaryFixture(overrides: Partial<BudgetSummaryDto> = {}): BudgetSummaryDto {
  return {
    month: '2026-09',
    currencyCode: 'PHP',
    totalBudget: '8000.0000',
    totalSpent: '6000.0000',
    totalRemaining: '2000.0000',
    totalOverBudget: '0.0000',
    overBudgetCount: 0,
    items: [foodBudget],
    ...overrides,
  };
}
