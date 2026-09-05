import type { AccountDto, CategoryDto } from '@expense-tracker/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { TransactionForm } from './transaction-form';

function account(
  id: string,
  name: string,
  currencyCode: string,
  type: AccountDto['type'],
): AccountDto {
  const openingBalance = name === 'Main Bank' ? '1000.0000' : '0.0000';

  return {
    id,
    name,
    type,
    currencyCode,
    openingBalance,
    balance: openingBalance,
    baseCurrencyCode: 'PHP',
    baseOpeningBalance: openingBalance,
    baseBalance: openingBalance,
    exchangeRateToBase: '1.000000000000',
    exchangeRateEffectiveOn: '2026-09-04',
    exchangeRateProvider: currencyCode === 'PHP' ? 'IDENTITY' : 'FRANKFURTER',
    exchangeRateStatus: 'LATEST',
    isArchived: false,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
  };
}

const accounts: AccountDto[] = [
  account('5c563303-3331-4df7-a55b-cd58dd199e5c', 'Main Bank', 'PHP', 'BANK'),
  account('fa1cb8ac-e103-47ce-b92a-f22faec4df6e', 'USD Wallet', 'USD', 'E_WALLET'),
];

const categories: CategoryDto[] = [
  {
    id: '8187d953-16b6-40ea-8bfc-b701105c2b0f',
    name: 'Food',
    type: 'EXPENSE',
    source: 'DEFAULT',
    isArchived: false,
    usageCount: 0,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
  },
];

function renderWithQueryClient(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe('TransactionForm', () => {
  it('switches from category selection to destination-account selection for transfers', async () => {
    const user = userEvent.setup();
    renderWithQueryClient(
      <TransactionForm
        accounts={accounts}
        baseCurrencyCode="PHP"
        categories={categories}
        onCancel={jest.fn()}
        onSubmit={jest.fn()}
        submitting={false}
      />,
    );

    expect(screen.getByLabelText('Category')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Transaction type'), 'TRANSFER');
    expect(screen.queryByLabelText('Category')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Destination account')).toBeInTheDocument();
  });

  it('shows that a transfer amount uses the selected source account currency', async () => {
    const user = userEvent.setup();
    renderWithQueryClient(
      <TransactionForm
        accounts={accounts}
        baseCurrencyCode="PHP"
        categories={categories}
        onCancel={jest.fn()}
        onSubmit={jest.fn()}
        submitting={false}
      />,
    );

    await user.selectOptions(screen.getByLabelText('Account'), accounts[1].id);
    expect(screen.getByText('Amount (USD)')).toBeInTheDocument();
  });
});
