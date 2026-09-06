import type { Prisma } from '../../generated/prisma/client';
import { getPrisma } from '../../infrastructure/database/prisma';
import { AppError } from '../../shared/errors/app-error';
import type {
  BudgetCategoryRecord,
  BudgetMonthRecords,
  BudgetRecord,
  BudgetRepository,
  CreateBudgetRecord,
} from './budget.types';

const includeCategory = {
  category: { select: { id: true, name: true, type: true, isArchived: true } },
} as const;

type DatabaseBudget = Prisma.BudgetGetPayload<{ include: typeof includeCategory }>;

function toRecord(record: DatabaseBudget): BudgetRecord {
  return { ...record, amount: record.amount.toString(), currencyCode: record.currencyCode.trim() };
}

export class PrismaBudgetRepository implements BudgetRepository {
  private readonly prisma = getPrisma();

  public async findMonth(userId: string, start: Date, end: Date): Promise<BudgetMonthRecords> {
    // A coherent read prevents budgets and spending being read from different
    // snapshots if another request edits them between these two queries.
    return this.prisma.$transaction(
      async (transaction) => {
        const budgets = await transaction.budget.findMany({
          where: { userId, monthStart: start },
          include: includeCategory,
          orderBy: [{ category: { name: 'asc' } }, { id: 'asc' }],
        });
        if (budgets.length === 0) return { budgets: [], spending: [] };
        // Do not filter archived accounts/categories: archiving must not erase
        // historical spending. Group the persisted baseAmount, NEVER native amount.
        const groups = await transaction.transaction.groupBy({
          by: ['categoryId', 'baseCurrencyCode'],
          where: {
            userId,
            type: 'EXPENSE',
            categoryId: { in: budgets.map((budget) => budget.categoryId) },
            occurredOn: { gte: start, lt: end },
          },
          _sum: { baseAmount: true },
        });
        return {
          budgets: budgets.map(toRecord),
          spending: groups.flatMap((group) =>
            group.categoryId === null
              ? []
              : [
                  {
                    categoryId: group.categoryId,
                    baseCurrencyCode: group.baseCurrencyCode.trim(),
                    amount: group._sum.baseAmount?.toFixed(4) ?? '0.0000',
                  },
                ],
          ),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  public async findById(userId: string, id: string): Promise<BudgetRecord | null> {
    const record = await this.prisma.budget.findFirst({
      where: { id, userId },
      include: includeCategory,
    });
    return record ? toRecord(record) : null;
  }

  public async findCategory(userId: string, id: string): Promise<BudgetCategoryRecord | null> {
    return this.prisma.category.findFirst({
      where: { id, userId },
      select: { id: true, userId: true, name: true, type: true, isArchived: true },
    });
  }

  public async create(input: CreateBudgetRecord): Promise<BudgetRecord> {
    return this.prisma.$transaction(async (tx) => {
      const owners = await tx.$queryRaw<
        Array<{ base_currency: string }>
      >`SELECT base_currency FROM users WHERE id = ${input.userId}::uuid FOR SHARE`;
      if (!owners[0] || owners[0].base_currency.trim() !== input.currencyCode)
        throw new AppError(
          409,
          'BUDGET_CURRENCY_MISMATCH',
          'Your reporting currency changed. Reload and try again.',
        );
      const record = await tx.budget.create({
        data: {
          monthStart: input.monthStart,
          amount: input.amount,
          currencyCode: input.currencyCode,
          user: { connect: { id: input.userId } },
          // Recheck ownership/eligibility in the write, not just in the form.
          category: {
            connect: {
              id: input.categoryId,
              userId: input.userId,
              type: 'EXPENSE',
              isArchived: false,
            },
          },
        },
        include: includeCategory,
      });
      return toRecord(record);
    });
  }

  public async updateAmount(userId: string, id: string, amount: string): Promise<BudgetRecord> {
    return toRecord(
      await this.prisma.budget.update({
        where: { id, userId },
        data: { amount },
        include: includeCategory,
      }),
    );
  }

  public async delete(userId: string, id: string): Promise<boolean> {
    const result = await this.prisma.budget.deleteMany({ where: { id, userId } });
    return result.count === 1;
  }
}
