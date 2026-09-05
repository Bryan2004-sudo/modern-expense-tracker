import type { AuthenticatedUserDto, BudgetCategoryDto } from '@expense-tracker/contracts';

export type BudgetOwner = Pick<AuthenticatedUserDto, 'id' | 'baseCurrency'>;

export interface BudgetRecord {
  id: string;
  userId: string;
  categoryId: string;
  category: BudgetCategoryDto;
  monthStart: Date;
  amount: string;
  currencyCode: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface BudgetCategoryRecord extends BudgetCategoryDto {
  userId: string;
}

export interface BudgetSpendingRecord {
  categoryId: string;
  baseCurrencyCode: string;
  amount: string;
}

export interface BudgetMonthRecords {
  budgets: BudgetRecord[];
  spending: BudgetSpendingRecord[];
}

export interface CreateBudgetRecord {
  userId: string;
  categoryId: string;
  monthStart: Date;
  amount: string;
  currencyCode: string;
}

/** A small data-access port makes business rules testable without PostgreSQL. */
export interface BudgetRepository {
  findMonth(userId: string, start: Date, end: Date): Promise<BudgetMonthRecords>;
  findById(userId: string, id: string): Promise<BudgetRecord | null>;
  findCategory(userId: string, id: string): Promise<BudgetCategoryRecord | null>;
  create(input: CreateBudgetRecord): Promise<BudgetRecord>;
  updateAmount(userId: string, id: string, amount: string): Promise<BudgetRecord>;
  delete(userId: string, id: string): Promise<boolean>;
}
