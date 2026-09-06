'use client';
import type { ReportingPeriod } from '@expense-tracker/contracts';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import { getAnalytics } from '../api/analytics';
export function useAnalytics(period: ReportingPeriod, date: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['analytics', user?.uid, period, date],
    queryFn: ({ signal }) => getAnalytics(period, date, signal),
    enabled: Boolean(user && date),
    refetchInterval: 60_000,
    staleTime: 15_000,
  });
}
