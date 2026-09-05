import type { AccountDto, CurrencyDto } from '@expense-tracker/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AccountForm } from './account-form';

const currencies: CurrencyDto[] = [
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱' },
  { code: 'USD', name: 'United States Dollar', symbol: '$' },
];

const existingAccount: AccountDto = {
  id: '5c563303-3331-4df7-a55b-cd58dd199e5c',
  name: 'USD Savings',
  type: 'BANK',
  currencyCode: 'USD',
  openingBalance: '100.0000',
  balance: '100.0000',
  baseCurrencyCode: 'PHP',
  baseOpeningBalance: '5700.0000',
  baseBalance: '5700.0000',
  exchangeRateToBase: '57.000000000000',
  exchangeRateEffectiveOn: '2026-09-04',
  exchangeRateProvider: 'FRANKFURTER',
  exchangeRateStatus: 'LATEST',
  isArchived: false,
  createdAt: '2026-09-04T00:00:00.000Z',
  updatedAt: '2026-09-04T00:00:00.000Z',
};

describe('AccountForm', () => {
  it('submits the selected currency when creating an account', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn().mockResolvedValue(undefined);

    render(
      <AccountForm
        baseCurrencyCode="PHP"
        currencies={currencies}
        onCancel={jest.fn()}
        onSubmit={onSubmit}
        submitting={false}
      />,
    );

    await user.type(screen.getByLabelText('Account name'), 'USD Savings');
    await user.selectOptions(screen.getByLabelText('Account currency'), 'USD');
    await user.clear(screen.getByLabelText(/Opening balance/));
    await user.type(screen.getByLabelText(/Opening balance/), '100');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        name: 'USD Savings',
        type: 'CASH',
        currencyCode: 'USD',
        openingBalance: '100',
      }),
    );
  });

  it('locks the currency when editing an existing account', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn().mockResolvedValue(undefined);

    render(
      <AccountForm
        account={existingAccount}
        baseCurrencyCode="PHP"
        currencies={currencies}
        onCancel={jest.fn()}
        onSubmit={onSubmit}
        submitting={false}
      />,
    );

    expect(screen.getByLabelText('Account currency')).toBeDisabled();
    expect(screen.getByLabelText('Account currency')).toHaveValue('USD');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        name: 'USD Savings',
        type: 'BANK',
        openingBalance: '100.00',
      }),
    );
  });
});
