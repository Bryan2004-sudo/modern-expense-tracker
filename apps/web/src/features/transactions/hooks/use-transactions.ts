'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateTransactionInput, UpdateTransactionInput } from '@expense-tracker/contracts';
import { queryKeys } from '@/features/shared/query-keys';
import {
  createTransaction,
  deleteTransaction,
  listTransactions,
  type TransactionFilters,
  updateTransaction,
} from '../api/transactions';
export function useTransactions(filters: TransactionFilters) {
  return useQuery({
    queryKey: queryKeys.transactions(filters),
    refetchInterval: 60000,
    queryFn: () => listTransactions(filters),
  });
}
function useRefreshTransactions() {
  const client = useQueryClient();
  return async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['analytics'] }),
      client.invalidateQueries({ queryKey: ['insights'] }),
      client.invalidateQueries({ queryKey: ['recurring'] }),
      client.invalidateQueries({ queryKey: ['savings-goals'] }),
      client.invalidateQueries({ queryKey: queryKeys.budgets }),
      client.invalidateQueries({ queryKey: ['transactions'] }),
      client.invalidateQueries({ queryKey: ['accounts'] }),
      client.invalidateQueries({ queryKey: queryKeys.dashboard }),
    ]);
  };
}
export function useCreateTransaction() {
  const refresh = useRefreshTransactions();
  return useMutation({
    mutationFn: (input: CreateTransactionInput) => createTransaction(input),
    onSuccess: refresh,
  });
}
export function useUpdateTransaction() {
  const refresh = useRefreshTransactions();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTransactionInput }) =>
      updateTransaction(id, input),
    onSuccess: refresh,
  });
}
export function useDeleteTransaction() {
  const refresh = useRefreshTransactions();
  return useMutation({ mutationFn: (id: string) => deleteTransaction(id), onSuccess: refresh });
}
