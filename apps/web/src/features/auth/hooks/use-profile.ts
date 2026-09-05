'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/features/shared/query-keys';
import { getProfile } from '../api/profile';

export function useProfile() {
  return useQuery({
    queryKey: queryKeys.profile,
    queryFn: getProfile,
    staleTime: 5 * 60_000,
  });
}
