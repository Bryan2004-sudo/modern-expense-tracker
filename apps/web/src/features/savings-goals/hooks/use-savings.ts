'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import { refreshFinance } from '@/features/shared/refresh-finance';
import { listSavings, savingsHistory, eligibleTransfers, savingsAction } from '../api/savings';
export function useSavings(includeArchived: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['savings-goals', user?.uid, 'list', includeArchived],
    queryFn: ({ signal }) => listSavings(includeArchived, signal),
    enabled: Boolean(user),
  });
}
export function useSavingsHistory(id: string, page: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['savings-goals', user?.uid, 'history', id, page],
    queryFn: ({ signal }) => savingsHistory(id, page, signal),
    enabled: Boolean(user && id),
  });
}
export function useEligibleTransfers(page: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['savings-goals', user?.uid, 'transfers', page],
    queryFn: ({ signal }) => eligibleTransfers(page, signal),
    enabled: Boolean(user),
  });
}
export function useSavingsAction() {
  const client = useQueryClient();
  return useMutation({ mutationFn: savingsAction, onSuccess: () => refreshFinance(client) });
}
