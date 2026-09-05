import type { BudgetCategoryRecord } from '../src/modules/budgets/budget.types';
import { BudgetService } from '../src/modules/budgets/budget.service';
import {
  budgetCategory,
  budgetCategoryId,
  budgetId,
  budgetOwner,
  budgetRecord,
  budgetRepositoryMock,
} from './helpers/budget.fixtures';

describe('BudgetService', () => {
  it('creates a budget using the authenticated owner and base currency', async () => {
    const repository = budgetRepositoryMock();
    repository.findCategory.mockResolvedValue(budgetCategory());
    const service = new BudgetService(repository);
    const result = await service.create(budgetOwner, {
      categoryId: budgetCategoryId,
      month: '2026-09',
      amount: '8000',
    });
    expect(repository.create).toHaveBeenCalledWith({
      userId: budgetOwner.id,
      categoryId: budgetCategoryId,
      monthStart: new Date('2026-09-01T00:00:00Z'),
      amount: '8000.0000',
      currencyCode: 'PHP',
    });
    expect(result).not.toHaveProperty('userId');
    expect(result.amount).toBe('8000.0000');
  });
  it('returns a conflict for duplicate creation, including a concurrent unique-constraint failure', async () => {
    const repository = budgetRepositoryMock();
    repository.findCategory.mockResolvedValue(budgetCategory());
    repository.create.mockRejectedValue({ code: 'P2002' });
    await expect(
      new BudgetService(repository).create(budgetOwner, {
        categoryId: budgetCategoryId,
        month: '2026-09',
        amount: '1',
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'DUPLICATE_BUDGET' });
  });
  it.each<[BudgetCategoryRecord | null, string]>([
    [null, 'CATEGORY_NOT_FOUND'],
    [budgetCategory({ userId: 'another-user' }), 'CATEGORY_NOT_FOUND'],
    [budgetCategory({ type: 'INCOME' }), 'BUDGET_EXPENSE_CATEGORY_REQUIRED'],
    [budgetCategory({ isArchived: true }), 'CATEGORY_ARCHIVED'],
  ])('rejects an unavailable or unsuitable category', async (category, code) => {
    const repository = budgetRepositoryMock();
    repository.findCategory.mockResolvedValue(category);
    await expect(
      new BudgetService(repository).create(budgetOwner, {
        categoryId: budgetCategoryId,
        month: '2026-09',
        amount: '10',
      }),
    ).rejects.toMatchObject({ code });
    expect(repository.create).not.toHaveBeenCalled();
  });
  it('returns zero totals for an empty month', async () => {
    const result = await new BudgetService(budgetRepositoryMock()).summary(budgetOwner, '2026-09');
    expect(result).toMatchObject({
      items: [],
      totalBudget: '0.0000',
      totalSpent: '0.0000',
      totalRemaining: '0.0000',
      totalOverBudget: '0.0000',
      overBudgetCount: 0,
    });
  });
  it('calculates exact per-category progress without offsetting overspends', async () => {
    const repository = budgetRepositoryMock();
    repository.findMonth.mockResolvedValue({
      budgets: [
        budgetRecord(),
        budgetRecord({
          id: 'transport-budget',
          categoryId: 'transport',
          amount: '3000',
          category: { id: 'transport', name: 'Transportation', type: 'EXPENSE', isArchived: false },
        }),
      ],
      spending: [{ categoryId: budgetCategoryId, amount: '9000', baseCurrencyCode: 'PHP' }],
    });
    const result = await new BudgetService(repository).summary(budgetOwner, '2026-09');
    expect(repository.findMonth).toHaveBeenCalledWith(
      budgetOwner.id,
      new Date('2026-09-01T00:00:00Z'),
      new Date('2026-10-01T00:00:00Z'),
    );
    expect(result).toMatchObject({
      totalBudget: '11000.0000',
      totalSpent: '9000.0000',
      totalRemaining: '2000.0000',
      totalOverBudget: '1000.0000',
      overBudgetCount: 1,
    });
    expect(result.items[0]).toMatchObject({
      progressPercentage: 112.5,
      remainingAmount: '-1000.0000',
      isOverBudget: true,
    });
  });
  it('uses saved base amounts and retains archived category history without any FX provider', async () => {
    const repository = budgetRepositoryMock();
    const category = {
      id: budgetCategoryId,
      name: 'Food',
      type: 'EXPENSE' as const,
      isArchived: true,
    };
    repository.findMonth.mockResolvedValue({
      budgets: [budgetRecord({ category })],
      spending: [{ categoryId: budgetCategoryId, baseCurrencyCode: 'PHP', amount: '570.0000' }],
    });
    const result = await new BudgetService(repository).summary(budgetOwner, '2026-09');
    expect(result.items[0]).toMatchObject({
      spentAmount: '570.0000',
      category: { isArchived: true },
    });
  });
  it('does not silently ignore mismatched historical base currencies', async () => {
    const repository = budgetRepositoryMock();
    repository.findMonth.mockResolvedValue({
      budgets: [budgetRecord()],
      spending: [{ categoryId: budgetCategoryId, baseCurrencyCode: 'USD', amount: '10' }],
    });
    await expect(
      new BudgetService(repository).summary(budgetOwner, '2026-09'),
    ).rejects.toMatchObject({ code: 'BUDGET_CURRENCY_MISMATCH' });
  });
  it('allows correcting an existing plan for an archived category', async () => {
    const repository = budgetRepositoryMock();
    repository.findById.mockResolvedValue(
      budgetRecord({
        category: { id: budgetCategoryId, name: 'Food', type: 'EXPENSE', isArchived: true },
      }),
    );
    repository.updateAmount.mockResolvedValue(budgetRecord({ amount: '10000' }));
    const result = await new BudgetService(repository).update(budgetOwner, budgetId, {
      amount: '10000',
    });
    expect(repository.updateAmount).toHaveBeenCalledWith(budgetOwner.id, budgetId, '10000.0000');
    expect(result.amount).toBe('10000.0000');
  });
  it('does not update another user budget', async () => {
    const repository = budgetRepositoryMock();
    await expect(
      new BudgetService(repository).update(budgetOwner, budgetId, { amount: '1' }),
    ).rejects.toMatchObject({ code: 'BUDGET_NOT_FOUND', statusCode: 404 });
    expect(repository.findById).toHaveBeenCalledWith(budgetOwner.id, budgetId);
    expect(repository.updateAmount).not.toHaveBeenCalled();
  });
  it('deletes only the owned plan and returns 404 when it is absent', async () => {
    const repository = budgetRepositoryMock();
    const service = new BudgetService(repository);
    await expect(service.delete(budgetOwner, budgetId)).rejects.toMatchObject({ statusCode: 404 });
    repository.delete.mockResolvedValue(true);
    await expect(service.delete(budgetOwner, budgetId)).resolves.toEqual({ id: budgetId });
    expect(repository.delete).toHaveBeenLastCalledWith(budgetOwner.id, budgetId);
  });
  it('preserves unexpected persistence errors instead of mislabelling them as auth failures', async () => {
    const repository = budgetRepositoryMock();
    const failure = new Error('database unavailable');
    repository.findMonth.mockRejectedValue(failure);
    await expect(new BudgetService(repository).summary(budgetOwner, '2026-09')).rejects.toBe(
      failure,
    );
  });
});
