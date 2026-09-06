import type { CategorySource, CategoryType } from '@expense-tracker/contracts';

export interface CategoryRecord {
  id: string;
  userId: string;
  name: string;
  normalizedName: string;
  type: CategoryType;
  source: CategorySource;
  isArchived: boolean;
  usageCount: number;
  budgetCount?: number;
  recurringCount?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCategoryRecord {
  userId: string;
  name: string;
  normalizedName: string;
  type: CategoryType;
  source: CategorySource;
}

export interface UpdateCategoryRecord {
  name?: string;
  normalizedName?: string;
  type?: CategoryType;
  isArchived?: boolean;
}
