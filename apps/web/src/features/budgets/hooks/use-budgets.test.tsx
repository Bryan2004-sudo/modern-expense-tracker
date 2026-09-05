import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBudget, getBudgetSummary } from '../api/budgets';
import { useCreateBudget, useBudgetSummary } from './use-budgets';
import { foodBudget, summaryFixture } from '../components/budget.fixtures';

jest.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: { uid: 'firebase-user-a' }, loading: false }),
}));
jest.mock('../api/budgets', () => ({
  createBudget: jest.fn(),
  updateBudget: jest.fn(),
  deleteBudget: jest.fn(),
  getBudgetSummary: jest.fn(),
}));

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  return { client, wrapper: Wrapper };
}
describe('budget server-state hooks', () => {
  it('scopes monthly queries by signed-in identity and month', async () => {
    jest.mocked(getBudgetSummary).mockResolvedValue(summaryFixture());
    const { client, wrapper } = setup();
    const { result, unmount } = renderHook(() => useBudgetSummary('2026-09'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryData(['budgets', 'firebase-user-a', '2026-09'])).toEqual(
      summaryFixture(),
    );
    unmount();
    client.clear();
  });
  it('refreshes both budget summaries and category protection counts after creation', async () => {
    jest.mocked(createBudget).mockResolvedValue(foodBudget);
    const { client, wrapper } = setup();
    const invalidate = jest.spyOn(client, 'invalidateQueries');
    const { result, unmount } = renderHook(() => useCreateBudget(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        categoryId: foodBudget.category.id,
        month: '2026-09',
        amount: '8000',
      });
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['budgets'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['categories'] });
    unmount();
    client.clear();
  });
});
