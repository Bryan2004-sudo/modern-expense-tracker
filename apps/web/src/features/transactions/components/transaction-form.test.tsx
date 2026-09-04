import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AccountDto, CategoryDto } from '@expense-tracker/contracts';
import { TransactionForm } from './transaction-form';

const accounts: AccountDto[] = [
  {
    id: '5c563303-3331-4df7-a55b-cd58dd199e5c',
    name: 'Main Bank',
    type: 'BANK',
    currencyCode: 'PHP',
    openingBalance: '1000.0000',
    balance: '1000.0000',
    isArchived: false,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
  },
  {
    id: 'fa1cb8ac-e103-47ce-b92a-f22faec4df6e',
    name: 'E-wallet',
    type: 'E_WALLET',
    currencyCode: 'PHP',
    openingBalance: '0.0000',
    balance: '0.0000',
    isArchived: false,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
  },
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

describe('TransactionForm', () => {
  it('switches from category selection to destination-account selection for transfers', async () => {
    const user = userEvent.setup();
    render(
      <TransactionForm
        accounts={accounts}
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
});
