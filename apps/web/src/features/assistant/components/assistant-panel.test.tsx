import { fireEvent, render, screen } from '@testing-library/react';
import { AssistantPanel } from './assistant-panel';
import { apiRequest } from '@/lib/api/http-client';
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/features/auth/hooks/use-profile', () => ({
  useProfile: () => ({ data: { id: 'user-a', baseCurrency: 'PHP', timeZone: 'Asia/Manila' } }),
}));
jest.mock('@/lib/api/http-client', () => ({
  apiRequest: jest.fn(),
  queryString: (value: Record<string, string>) => `?${new URLSearchParams(value)}`,
}));
jest.mock('@/features/transactions/components/draft-review', () => ({
  DraftReview: () => <div>Existing transaction review form</div>,
}));
jest.mock('./budget-draft-review', () => ({
  BudgetDraftReview: () => <div>Existing budget review form</div>,
}));
afterEach(() => jest.clearAllMocks());
it('prepares a local draft without any API write or raw-message request', () => {
  render(<AssistantPanel />);
  fireEvent.click(screen.getByRole('button', { name: 'Open Ledgerly Assistant' }));
  fireEvent.change(screen.getByLabelText('What would you like to do?'), {
    target: { value: 'add PHP 150 for lunch today' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByText('Prepared draft — not saved')).toBeInTheDocument();
  expect(apiRequest).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Review transaction form' }));
  expect(screen.getByText('Existing transaction review form')).toBeInTheDocument();
  expect(apiRequest).not.toHaveBeenCalled();
});
it('declines a destructive command without calling the backend', () => {
  render(<AssistantPanel />);
  fireEvent.click(screen.getByRole('button', { name: 'Open Ledgerly Assistant' }));
  fireEvent.change(screen.getByLabelText('What would you like to do?'), {
    target: { value: 'delete all transactions' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByText(/I cannot execute database commands/)).toBeInTheDocument();
  expect(apiRequest).not.toHaveBeenCalled();
});
