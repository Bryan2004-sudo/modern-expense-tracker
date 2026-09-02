import { QueryClient } from '@tanstack/react-query';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          const status =
            typeof error === 'object' && error !== null && 'status' in error
              ? (error as { status?: unknown }).status
              : undefined;
          return typeof status === 'number' && status < 500 ? false : failureCount < 2;
        },
        staleTime: 30_000,
      },
      mutations: { retry: false },
    },
  });
}
