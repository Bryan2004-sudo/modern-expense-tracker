export const queryKeys = {
  profile: ['profile'] as const,
  accounts: (includeArchived: boolean) => ['accounts', { includeArchived }] as const,
  categories: (includeArchived: boolean, type?: string) =>
    ['categories', { includeArchived, type }] as const,
  transactions: (filters: object) => ['transactions', filters] as const,
  dashboard: ['dashboard'] as const,
};
