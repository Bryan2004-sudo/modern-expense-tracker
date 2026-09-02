import type {
  CategoryDto,
  CategoryType,
  CreateCategoryInput,
  DeleteCategoryResultDto,
  UpdateCategoryInput,
} from '@expense-tracker/contracts';
import { apiRequest, queryString } from '@/lib/api/http-client';

export function listCategories(
  includeArchived = false,
  type?: CategoryType,
): Promise<CategoryDto[]> {
  return apiRequest(`/categories${queryString({ includeArchived, type })}`);
}

export function createCategory(input: CreateCategoryInput): Promise<CategoryDto> {
  return apiRequest('/categories', { method: 'POST', body: input });
}

export function updateCategory(id: string, input: UpdateCategoryInput): Promise<CategoryDto> {
  return apiRequest(`/categories/${id}`, { method: 'PATCH', body: input });
}

export function deleteCategory(id: string): Promise<DeleteCategoryResultDto> {
  return apiRequest(`/categories/${id}`, { method: 'DELETE' });
}
