'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateAccountInput, UpdateAccountInput } from '@expense-tracker/contracts';
import { queryKeys } from '@/features/shared/query-keys';
import { createAccount, deleteAccount, listAccounts, updateAccount } from '../api/accounts';
export function useAccounts(includeArchived = false) {
  return useQuery({
    queryKey: queryKeys.accounts(includeArchived),
    refetchInterval: 60000,
    queryFn: () => listAccounts(includeArchived),
  });
}
function useRefreshAccounts() {
  const client = useQueryClient();
  return async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['analytics'] }),
      client.invalidateQueries({ queryKey: ['insights'] }),
      client.invalidateQueries({ queryKey: ['recurring'] }),
      client.invalidateQueries({ queryKey: ['savings-goals'] }),
      client.invalidateQueries({ queryKey: ['accounts'] }),
      client.invalidateQueries({ queryKey: queryKeys.dashboard }),
      client.invalidateQueries({ queryKey: ['transactions'] }),
    ]);
  };
}
export function useCreateAccount() {
  const refresh = useRefreshAccounts();
  return useMutation({
    mutationFn: (input: CreateAccountInput) => createAccount(input),
    onSuccess: refresh,
  });
}
export function useUpdateAccount() {
  const refresh = useRefreshAccounts();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateAccountInput }) =>
      updateAccount(id, input),
    onSuccess: refresh,
  });
}
export function useDeleteAccount() {
  const refresh = useRefreshAccounts();
  return useMutation({ mutationFn: (id: string) => deleteAccount(id), onSuccess: refresh });
}
