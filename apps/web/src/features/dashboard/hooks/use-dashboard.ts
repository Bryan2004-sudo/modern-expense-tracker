'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/features/shared/query-keys';
import { getDashboardSummary } from '../api/dashboard';

export function useDashboard() {
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: getDashboardSummary,
    refetchInterval: 60_000,
  });
}
