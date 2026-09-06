'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateBudgetInput, UpdateBudgetInput } from '@expense-tracker/contracts';
import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/features/shared/query-keys';
import { createBudget, deleteBudget, getBudgetSummary, updateBudget } from '../api/budgets';

export function useBudgetSummary(month: string) {
  const { user } = useAuth();
  return useQuery({
    // Isolate these financial queries even if another profile signs in on the
    // same browser. Abort abandoned month queries to avoid stale screen data.
    queryKey: queryKeys.budgetSummary(user?.uid ?? '', month),
    queryFn: ({ signal }) => getBudgetSummary(month, signal),
    enabled: Boolean(user && month),
    staleTime: 15_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

function useRefreshBudgets() {
  const client = useQueryClient();
  return async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.budgets }),
      // Budget usage locks category type/deletion, so its count also changes.
      client.invalidateQueries({ queryKey: ['categories'] }),
    ]);
  };
}
export function useCreateBudget() {
  const refresh = useRefreshBudgets();
  return useMutation({
    mutationFn: (input: CreateBudgetInput) => createBudget(input),
    onSuccess: refresh,
  });
}
export function useUpdateBudget() {
  const refresh = useRefreshBudgets();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateBudgetInput }) =>
      updateBudget(id, input),
    onSuccess: refresh,
  });
}
export function useDeleteBudget() {
  const refresh = useRefreshBudgets();
  return useMutation({ mutationFn: (id: string) => deleteBudget(id), onSuccess: refresh });
}
