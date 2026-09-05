import type { CategoryRepository } from '../src/modules/categories/category.repository';
import { CategoryService } from '../src/modules/categories/category.service';
import type { CategoryRecord } from '../src/modules/categories/category.types';

const record: CategoryRecord = {
  id: 'food',
  userId: 'owner',
  name: 'Food',
  normalizedName: 'food',
  type: 'EXPENSE',
  source: 'CUSTOM',
  isArchived: false,
  usageCount: 0,
  budgetCount: 1,
  createdAt: new Date('2026-09-01'),
  updatedAt: new Date('2026-09-01'),
};
function repository(): jest.Mocked<CategoryRepository> {
  return {
    findAll: jest.fn().mockResolvedValue([record]),
    findById: jest.fn().mockResolvedValue(record),
    findByNormalizedName: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue(record),
    update: jest.fn().mockResolvedValue({ ...record, isArchived: true }),
    delete: jest.fn().mockResolvedValue(undefined),
  };
}
describe('categories used by monthly budgets', () => {
  it('archives instead of deleting even when there are no transactions', async () => {
    const mock = repository();
    await expect(new CategoryService(mock).delete('owner', 'food')).resolves.toEqual({
      id: 'food',
      disposition: 'archived',
    });
    expect(mock.delete).not.toHaveBeenCalled();
    expect(mock.update).toHaveBeenCalledWith('owner', 'food', { isArchived: true });
  });
  it('cannot change the category type underneath a budget', async () => {
    const mock = repository();
    await expect(
      new CategoryService(mock).update('owner', 'food', { type: 'INCOME' }),
    ).rejects.toMatchObject({ code: 'CATEGORY_TYPE_LOCKED' });
    expect(mock.update).not.toHaveBeenCalled();
  });
  it('keeps the original transaction count separate from the budget count', async () => {
    const [category] = await new CategoryService(repository()).list('owner', true);
    expect(category).toMatchObject({ usageCount: 0, budgetCount: 1 });
  });
});
