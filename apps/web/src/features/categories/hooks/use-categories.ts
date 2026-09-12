'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CategoryType,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '@expense-tracker/contracts';
import { queryKeys } from '@/features/shared/query-keys';
import { createCategory, deleteCategory, listCategories, updateCategory } from '../api/categories';
export function useCategories(includeArchived = false, type?: CategoryType) {
  return useQuery({
    queryKey: queryKeys.categories(includeArchived, type),
    queryFn: () => listCategories(includeArchived, type),
  });
}
function useRefreshCategories() {
  const client = useQueryClient();
  return async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['analytics'] }),
      client.invalidateQueries({ queryKey: ['insights'] }),
      client.invalidateQueries({ queryKey: ['recurring'] }),
      client.invalidateQueries({ queryKey: ['savings-goals'] }),
      client.invalidateQueries({ queryKey: queryKeys.budgets }),
      client.invalidateQueries({ queryKey: ['categories'] }),
      client.invalidateQueries({ queryKey: ['transactions'] }),
      client.invalidateQueries({ queryKey: queryKeys.dashboard }),
    ]);
  };
}
export function useCreateCategory() {
  const refresh = useRefreshCategories();
  return useMutation({
    mutationFn: (input: CreateCategoryInput) => createCategory(input),
    onSuccess: refresh,
  });
}
export function useUpdateCategory() {
  const refresh = useRefreshCategories();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCategoryInput }) =>
      updateCategory(id, input),
    onSuccess: refresh,
  });
}
export function useDeleteCategory() {
  const refresh = useRefreshCategories();
  return useMutation({ mutationFn: (id: string) => deleteCategory(id), onSuccess: refresh });
}
