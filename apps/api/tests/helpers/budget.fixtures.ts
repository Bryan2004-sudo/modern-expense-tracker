import type {
  BudgetCategoryRecord,
  BudgetOwner,
  BudgetRecord,
  BudgetRepository,
} from '../../src/modules/budgets/budget.types';

export const budgetOwner: BudgetOwner = {
  id: '11111111-1111-4111-8111-111111111111',
  baseCurrency: 'PHP',
};
export const budgetId = '22222222-2222-4222-8222-222222222222';
export const budgetCategoryId = '33333333-3333-4333-8333-333333333333';

export function budgetCategory(
  overrides: Partial<BudgetCategoryRecord> = {},
): BudgetCategoryRecord {
  return {
    id: budgetCategoryId,
    userId: budgetOwner.id,
    name: 'Food and Dining',
    type: 'EXPENSE',
    isArchived: false,
    ...overrides,
  };
}
export function budgetRecord(overrides: Partial<BudgetRecord> = {}): BudgetRecord {
  return {
    id: budgetId,
    userId: budgetOwner.id,
    categoryId: budgetCategoryId,
    category: { id: budgetCategoryId, name: 'Food and Dining', type: 'EXPENSE', isArchived: false },
    monthStart: new Date('2026-09-01T00:00:00.000Z'),
    amount: '8000.0000',
    currencyCode: 'PHP',
    createdAt: new Date('2026-09-01T01:00:00.000Z'),
    updatedAt: new Date('2026-09-01T01:00:00.000Z'),
    ...overrides,
  };
}
export function budgetRepositoryMock(): jest.Mocked<BudgetRepository> {
  // Every method has a meaningful default. An unconfigured mock returning
  // undefined must not masquerade as the repository's explicit null contract.
  return {
    findMonth: jest.fn().mockResolvedValue({ budgets: [], spending: [] }),
    findById: jest.fn().mockResolvedValue(null),
    findCategory: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue(budgetRecord()),
    updateAmount: jest.fn().mockResolvedValue(budgetRecord()),
    delete: jest.fn().mockResolvedValue(false),
  };
}
