import type {
  CategoryDto,
  CategoryType,
  CreateCategoryInput,
  DeleteCategoryResultDto,
  UpdateCategoryInput,
} from '@expense-tracker/contracts';
import { AppError } from '../../shared/errors/app-error';
import { cleanDisplayName, normalizeName } from '../../shared/utils/normalize-name';
import type { CategoryRepository } from './category.repository';
import type { CategoryRecord } from './category.types';

function toDto(category: CategoryRecord): CategoryDto {
  return {
    id: category.id,
    name: category.name,
    type: category.type,
    source: category.source,
    isArchived: category.isArchived,
    usageCount: category.usageCount,
    budgetCount: category.budgetCount ?? 0,
    recurringCount: category.recurringCount ?? 0,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
  };
}

export class CategoryService {
  public constructor(private readonly repository: CategoryRepository) {}

  public async list(
    userId: string,
    includeArchived: boolean,
    type?: CategoryType,
  ): Promise<CategoryDto[]> {
    return (await this.repository.findAll(userId, includeArchived, type)).map(toDto);
  }

  public async get(userId: string, id: string): Promise<CategoryDto> {
    return toDto(await this.requireCategory(userId, id));
  }

  public async create(userId: string, input: CreateCategoryInput): Promise<CategoryDto> {
    const name = cleanDisplayName(input.name);
    const normalizedName = normalizeName(name);
    await this.assertUniqueName(userId, input.type, normalizedName);

    return toDto(
      await this.repository.create({
        userId,
        name,
        normalizedName,
        type: input.type,
        source: 'CUSTOM',
      }),
    );
  }

  public async update(
    userId: string,
    id: string,
    input: UpdateCategoryInput,
  ): Promise<CategoryDto> {
    const current = await this.requireCategory(userId, id);

    if (current.source === 'DEFAULT' && (input.name !== undefined || input.type !== undefined)) {
      throw new AppError(
        409,
        'DEFAULT_CATEGORY_LOCKED',
        'Default categories can be archived, but their name and type cannot be changed.',
      );
    }

    const update: {
      name?: string;
      normalizedName?: string;
      type?: CategoryType;
      isArchived?: boolean;
    } = {};
    const nextType = input.type ?? current.type;

    if (input.name !== undefined) {
      const name = cleanDisplayName(input.name);
      const normalizedName = normalizeName(name);
      await this.assertUniqueName(userId, nextType, normalizedName, id);
      update.name = name;
      update.normalizedName = normalizedName;
    } else if (input.type !== undefined) {
      await this.assertUniqueName(userId, input.type, current.normalizedName, id);
    }

    if (input.type !== undefined && input.type !== current.type) {
      if (
        current.usageCount > 0 ||
        (current.budgetCount ?? 0) > 0 ||
        (current.recurringCount ?? 0) > 0
      ) {
        throw new AppError(
          409,
          'CATEGORY_TYPE_LOCKED',
          'A category type cannot be changed after the category has transactions, budgets, or recurring schedules.',
        );
      }
      update.type = input.type;
    }

    if (input.isArchived !== undefined) update.isArchived = input.isArchived;
    return toDto(await this.repository.update(userId, id, update));
  }

  public async delete(userId: string, id: string): Promise<DeleteCategoryResultDto> {
    const category = await this.requireCategory(userId, id);

    if (
      category.source === 'DEFAULT' ||
      category.usageCount > 0 ||
      (category.budgetCount ?? 0) > 0 ||
      (category.recurringCount ?? 0) > 0
    ) {
      await this.repository.update(userId, id, { isArchived: true });
      return { id, disposition: 'archived' };
    }

    await this.repository.delete(userId, id);
    return { id, disposition: 'deleted' };
  }

  private async requireCategory(userId: string, id: string): Promise<CategoryRecord> {
    const category = await this.repository.findById(userId, id);
    if (!category) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'The requested category was not found.');
    }
    return category;
  }

  private async assertUniqueName(
    userId: string,
    type: CategoryType,
    normalizedName: string,
    excludeId?: string,
  ): Promise<void> {
    if (await this.repository.findByNormalizedName(userId, type, normalizedName, excludeId)) {
      throw new AppError(
        409,
        'DUPLICATE_CATEGORY_NAME',
        'You already have a category with this name and type, including archived categories.',
      );
    }
  }
}
