import { PrismaBudgetRepository } from '../src/modules/budgets/budget.repository';
import { budgetCategoryId, budgetOwner, budgetRecord } from './helpers/budget.fixtures';

const mockTransaction = {
  budget: { findMany: jest.fn(), create: jest.fn() },
  $queryRaw: jest.fn(),
  transaction: { groupBy: jest.fn() },
};
const mockPrisma = {
  $transaction: jest.fn(async (callback: (client: typeof mockTransaction) => Promise<unknown>) =>
    callback(mockTransaction),
  ),
  budget: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), deleteMany: jest.fn() },
  category: { findFirst: jest.fn() },
};
jest.mock('../src/infrastructure/database/prisma', () => ({ getPrisma: () => mockPrisma }));

describe('budget persistence query contracts (mocked Prisma)', () => {
  beforeEach(() => {
    mockTransaction.budget.findMany.mockResolvedValue([]);
    mockTransaction.$queryRaw.mockResolvedValue([{ base_currency: 'PHP' }]);
    mockTransaction.transaction.groupBy.mockResolvedValue([]);
  });
  it('queries saved base amounts for the owner, expense categories, and half-open month only', async () => {
    mockTransaction.budget.findMany.mockResolvedValue([budgetRecord()]);
    mockTransaction.transaction.groupBy.mockResolvedValue([
      {
        categoryId: budgetCategoryId,
        baseCurrencyCode: 'PHP',
        _sum: { baseAmount: { toFixed: () => '570.0000' } },
      },
    ]);
    const start = new Date('2026-09-01T00:00:00Z');
    const end = new Date('2026-10-01T00:00:00Z');
    const result = await new PrismaBudgetRepository().findMonth(budgetOwner.id, start, end);
    expect(mockTransaction.transaction.groupBy).toHaveBeenCalledWith({
      by: ['categoryId', 'baseCurrencyCode'],
      where: {
        userId: budgetOwner.id,
        type: 'EXPENSE',
        categoryId: { in: [budgetCategoryId] },
        occurredOn: { gte: start, lt: end },
      },
      _sum: { baseAmount: true },
    });
    expect(mockPrisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'RepeatableRead',
    });
    expect(result.spending).toEqual([
      { categoryId: budgetCategoryId, baseCurrencyCode: 'PHP', amount: '570.0000' },
    ]);
  });
  it('skips the transaction aggregate when no category is budgeted', async () => {
    await new PrismaBudgetRepository().findMonth(
      budgetOwner.id,
      new Date('2026-09-01'),
      new Date('2026-10-01'),
    );
    expect(mockTransaction.transaction.groupBy).not.toHaveBeenCalled();
  });
  it('rechecks owner and active expense category in the create write', async () => {
    mockTransaction.budget.create.mockResolvedValue(budgetRecord());
    await new PrismaBudgetRepository().create({
      userId: budgetOwner.id,
      categoryId: budgetCategoryId,
      amount: '8000',
      monthStart: new Date('2026-09-01'),
      currencyCode: 'PHP',
    });
    expect(mockTransaction.budget.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          user: { connect: { id: budgetOwner.id } },
          category: {
            connect: {
              id: budgetCategoryId,
              userId: budgetOwner.id,
              type: 'EXPENSE',
              isArchived: false,
            },
          },
        }),
      }),
    );
  });
  it('scopes deletion to both user ID and budget ID', async () => {
    mockPrisma.budget.deleteMany.mockResolvedValue({ count: 0 });
    await expect(
      new PrismaBudgetRepository().delete(budgetOwner.id, 'foreign-budget'),
    ).resolves.toBe(false);
    expect(mockPrisma.budget.deleteMany).toHaveBeenCalledWith({
      where: { userId: budgetOwner.id, id: 'foreign-budget' },
    });
  });
});
