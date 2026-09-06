'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import { refreshFinance } from '@/features/shared/refresh-finance';
import {
  listRecurring,
  recurringHistory,
  recurringAction,
  runDueRecurring,
} from '../api/recurring';
export function useRecurring(page: number, status?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['recurring', user?.uid, 'list', page, status],
    queryFn: ({ signal }) => listRecurring(page, status, signal),
    enabled: Boolean(user),
    refetchInterval: 60_000,
  });
}
export function useRecurringHistory(id: string, page: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['recurring', user?.uid, 'history', id, page],
    queryFn: ({ signal }) => recurringHistory(id, page, signal),
    enabled: Boolean(user && id),
    refetchInterval: 60_000,
  });
}
export function useRecurringAction() {
  const client = useQueryClient();
  return useMutation({ mutationFn: recurringAction, onSuccess: () => refreshFinance(client) });
}
export function useRunDue() {
  const client = useQueryClient();
  return useMutation({ mutationFn: runDueRecurring, onSuccess: () => refreshFinance(client) });
}
