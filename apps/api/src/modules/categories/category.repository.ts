import type { CategorySource, CategoryType } from '@expense-tracker/contracts';
import { getPrisma } from '../../infrastructure/database/prisma';
import type { CategoryRecord, CreateCategoryRecord, UpdateCategoryRecord } from './category.types';

export interface CategoryRepository {
  findAll(userId: string, includeArchived: boolean, type?: CategoryType): Promise<CategoryRecord[]>;
  findById(userId: string, id: string): Promise<CategoryRecord | null>;
  findByNormalizedName(
    userId: string,
    type: CategoryType,
    normalizedName: string,
    excludeId?: string,
  ): Promise<CategoryRecord | null>;
  create(input: CreateCategoryRecord): Promise<CategoryRecord>;
  update(userId: string, id: string, input: UpdateCategoryRecord): Promise<CategoryRecord>;
  delete(userId: string, id: string): Promise<void>;
}

function toRecord(category: {
  id: string;
  userId: string;
  name: string;
  normalizedName: string;
  type: CategoryType;
  source: CategorySource;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count: { transactions: number; budgets: number; recurringTransactionTemplates: number };
}): CategoryRecord {
  return {
    id: category.id,
    userId: category.userId,
    name: category.name,
    normalizedName: category.normalizedName,
    type: category.type,
    source: category.source,
    isArchived: category.isArchived,
    usageCount: category._count.transactions,
    budgetCount: category._count.budgets,
    recurringCount: category._count.recurringTransactionTemplates,
    createdAt: category.createdAt,
    updatedAt: category.updatedAt,
  };
}

export class PrismaCategoryRepository implements CategoryRepository {
  private readonly prisma = getPrisma();
  private readonly includeCount = {
    _count: { select: { transactions: true, budgets: true, recurringTransactionTemplates: true } },
  } as const;

  public async findAll(
    userId: string,
    includeArchived: boolean,
    type?: CategoryType,
  ): Promise<CategoryRecord[]> {
    const categories = await this.prisma.category.findMany({
      where: {
        userId,
        ...(includeArchived ? {} : { isArchived: false }),
        ...(type ? { type } : {}),
      },
      include: this.includeCount,
      orderBy: [{ type: 'asc' }, { source: 'asc' }, { name: 'asc' }],
    });
    return categories.map(toRecord);
  }

  public async findById(userId: string, id: string): Promise<CategoryRecord | null> {
    const category = await this.prisma.category.findFirst({
      where: { id, userId },
      include: this.includeCount,
    });
    return category ? toRecord(category) : null;
  }

  public async findByNormalizedName(
    userId: string,
    type: CategoryType,
    normalizedName: string,
    excludeId?: string,
  ): Promise<CategoryRecord | null> {
    const category = await this.prisma.category.findFirst({
      where: {
        userId,
        type,
        normalizedName,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      include: this.includeCount,
    });
    return category ? toRecord(category) : null;
  }

  public async create(input: CreateCategoryRecord): Promise<CategoryRecord> {
    const category = await this.prisma.category.create({
      data: input,
      include: this.includeCount,
    });
    return toRecord(category);
  }

  public async update(
    userId: string,
    id: string,
    input: UpdateCategoryRecord,
  ): Promise<CategoryRecord> {
    const category = await this.prisma.category.update({
      where: { id, userId },
      data: input,
      include: this.includeCount,
    });
    return toRecord(category);
  }

  public async delete(userId: string, id: string): Promise<void> {
    await this.prisma.category.delete({ where: { id, userId } });
  }
}
