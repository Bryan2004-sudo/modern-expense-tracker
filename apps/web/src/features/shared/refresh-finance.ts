import type { QueryClient } from '@tanstack/react-query';
export async function refreshFinance(client: QueryClient): Promise<void> {
  await Promise.all(
    [
      'recurring',
      'savings-goals',
      'analytics',
      'insights',
      'accounts',
      'categories',
      'transactions',
      'dashboard',
      'budgets',
    ].map((key) => client.invalidateQueries({ queryKey: [key] })),
  );
}
