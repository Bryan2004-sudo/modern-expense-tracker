import type {
  BudgetDto,
  BudgetProgressDto,
  BudgetSummaryDto,
  CreateBudgetInput,
  DeleteBudgetResultDto,
  UpdateBudgetInput,
} from '@expense-tracker/contracts';
import { AppError } from '../../shared/errors/app-error';
import { budgetMoneyUnits, calculateBudgetProgress, formatBudgetUnits } from './budget-calculation';
import { budgetMonthRange } from './budget-period';
import type { BudgetOwner, BudgetRecord, BudgetRepository } from './budget.types';

function toDto(record: BudgetRecord): BudgetDto {
  return {
    id: record.id,
    category: record.category,
    monthStart: record.monthStart.toISOString().slice(0, 10),
    amount: formatBudgetUnits(budgetMoneyUnits(record.amount)),
    currencyCode: record.currencyCode,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function databaseErrorHasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

export class BudgetService {
  public constructor(private readonly repository: BudgetRepository) {}

  public async summary(owner: BudgetOwner, month: string): Promise<BudgetSummaryDto> {
    const { start, end } = budgetMonthRange(month);
    const { budgets, spending } = await this.repository.findMonth(owner.id, start, end);
    const byCategory = new Map<string, bigint>();
    for (const group of spending) {
      this.assertCurrency(group.baseCurrencyCode, owner.baseCurrency);
      const amount = budgetMoneyUnits(group.amount);
      if (amount < 0n)
        throw new AppError(409, 'BUDGET_DATA_INVALID', 'Expense totals cannot be negative.');
      byCategory.set(group.categoryId, (byCategory.get(group.categoryId) ?? 0n) + amount);
    }
    const items: BudgetProgressDto[] = budgets.map((budget) => {
      this.assertCurrency(budget.currencyCode, owner.baseCurrency);
      return {
        ...toDto(budget),
        ...calculateBudgetProgress(
          budget.amount,
          formatBudgetUnits(byCategory.get(budget.categoryId) ?? 0n),
        ),
      };
    });
    let totalBudget = 0n;
    let totalSpent = 0n;
    let totalOverBudget = 0n;
    let overBudgetCount = 0;
    for (const item of items) {
      totalBudget += budgetMoneyUnits(item.amount);
      totalSpent += budgetMoneyUnits(item.spentAmount);
      totalOverBudget += budgetMoneyUnits(item.overBudgetAmount);
      if (item.isOverBudget) overBudgetCount += 1;
    }
    return {
      month,
      currencyCode: owner.baseCurrency,
      totalBudget: formatBudgetUnits(totalBudget),
      totalSpent: formatBudgetUnits(totalSpent),
      totalRemaining: formatBudgetUnits(totalBudget - totalSpent),
      totalOverBudget: formatBudgetUnits(totalOverBudget),
      overBudgetCount,
      items,
    };
  }

  public async list(owner: BudgetOwner, month: string): Promise<BudgetProgressDto[]> {
    return (await this.summary(owner, month)).items;
  }

  public async get(owner: BudgetOwner, id: string): Promise<BudgetDto> {
    return toDto(await this.requireBudget(owner, id));
  }

  public async create(owner: BudgetOwner, input: CreateBudgetInput): Promise<BudgetDto> {
    const category = await this.repository.findCategory(owner.id, input.categoryId);
    if (!category || category.userId !== owner.id) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'The requested category was not found.');
    }
    if (category.type !== 'EXPENSE') {
      throw new AppError(
        422,
        'BUDGET_EXPENSE_CATEGORY_REQUIRED',
        'Budgets are only available for expense categories.',
      );
    }
    if (category.isArchived) {
      throw new AppError(
        409,
        'CATEGORY_ARCHIVED',
        'Restore this category before creating a new budget.',
      );
    }
    const { start } = budgetMonthRange(input.month);
    const amount = this.positiveAmount(input.amount);
    try {
      return toDto(
        await this.repository.create({
          userId: owner.id,
          categoryId: category.id,
          monthStart: start,
          amount,
          currencyCode: owner.baseCurrency,
        }),
      );
    } catch (error: unknown) {
      // The UNIQUE constraint, not a check-then-insert race, is authoritative.
      if (databaseErrorHasCode(error, 'P2002')) {
        throw new AppError(
          409,
          'DUPLICATE_BUDGET',
          'This category already has a budget for this month. Edit that budget instead.',
        );
      }
      if (databaseErrorHasCode(error, 'P2025') || databaseErrorHasCode(error, 'P2003')) {
        throw new AppError(
          409,
          'BUDGET_CATEGORY_CHANGED',
          'The category changed while saving. Refresh and try again.',
        );
      }
      throw error;
    }
  }

  public async update(
    owner: BudgetOwner,
    id: string,
    input: UpdateBudgetInput,
  ): Promise<BudgetDto> {
    await this.requireBudget(owner, id);
    try {
      // Existing plans for archived categories can still be corrected/deleted.
      return toDto(
        await this.repository.updateAmount(owner.id, id, this.positiveAmount(input.amount)),
      );
    } catch (error: unknown) {
      if (databaseErrorHasCode(error, 'P2025')) throw this.notFound();
      throw error;
    }
  }

  public async delete(owner: BudgetOwner, id: string): Promise<DeleteBudgetResultDto> {
    // A budget is a plan, never a ledger transaction. Delete only the plan.
    if (!(await this.repository.delete(owner.id, id))) throw this.notFound();
    return { id };
  }

  private positiveAmount(value: string): string {
    const units = budgetMoneyUnits(value);
    if (units <= 0n || units > 9_999_999_999_999_999_999n) {
      throw new AppError(
        422,
        'INVALID_BUDGET_AMOUNT',
        'Enter a positive budget with at most 15 integer digits and four decimal places.',
      );
    }
    return formatBudgetUnits(units);
  }

  private async requireBudget(owner: BudgetOwner, id: string): Promise<BudgetRecord> {
    const record = await this.repository.findById(owner.id, id);
    if (!record || record.userId !== owner.id) throw this.notFound();
    this.assertCurrency(record.currencyCode, owner.baseCurrency);
    return record;
  }

  private notFound(): AppError {
    return new AppError(404, 'BUDGET_NOT_FOUND', 'The requested budget was not found.');
  }

  private assertCurrency(currencyCode: string, baseCurrency: string): void {
    if (currencyCode !== baseCurrency) {
      throw new AppError(
        409,
        'BUDGET_CURRENCY_MISMATCH',
        'Stored budget or expense currency does not match your base currency. No amounts were silently converted.',
      );
    }
  }
}
