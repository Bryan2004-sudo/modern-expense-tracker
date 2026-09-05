import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BudgetForm } from './budget-form';
import { foodBudget, foodCategory } from './budget.fixtures';

const common = {
  month: '2026-09',
  currencyCode: 'PHP',
  categories: [foodCategory],
  budgetedCategoryIds: [],
  submitting: false,
  onCancel: jest.fn(),
};

describe('BudgetForm', () => {
  it('creates a plan with month, category, and decimal-string amount only', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    render(<BudgetForm {...common} onSubmit={onSubmit} />);
    await user.selectOptions(screen.getByLabelText('Expense category'), foodCategory.id);
    await user.type(screen.getByLabelText('Budget amount (PHP)'), '8000');
    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        categoryId: foodCategory.id,
        month: '2026-09',
        amount: '8000',
      }),
    );
  });
  it('does not submit a zero budget', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    render(<BudgetForm {...common} onSubmit={onSubmit} />);
    await user.selectOptions(screen.getByLabelText('Expense category'), foodCategory.id);
    await user.type(screen.getByLabelText('Budget amount (PHP)'), '0');
    await user.click(screen.getByRole('button', { name: 'Create budget' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Amount must be greater than zero.');
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it('does not offer income, archived, or already-budgeted categories', () => {
    render(
      <BudgetForm
        {...common}
        budgetedCategoryIds={[foodCategory.id]}
        categories={[
          foodCategory,
          { ...foodCategory, id: 'income', name: 'Salary', type: 'INCOME' },
          { ...foodCategory, id: 'old', name: 'Old category', isArchived: true },
        ]}
        onSubmit={jest.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Create budget' })).toBeDisabled();
    expect(screen.queryByRole('option', { name: 'Salary' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Food and Dining' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Old category' })).not.toBeInTheDocument();
  });
  it('locks category and changes only amount when editing', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    render(<BudgetForm {...common} budget={foodBudget} onSubmit={onSubmit} />);
    expect(screen.getByLabelText('Expense category')).toBeDisabled();
    await user.clear(screen.getByLabelText('Budget amount (PHP)'));
    await user.type(screen.getByLabelText('Budget amount (PHP)'), '9000');
    await user.click(screen.getByRole('button', { name: 'Save budget' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ amount: '9000' }));
  });
  it('shows a server error without closing the form', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn().mockRejectedValue(new Error('This category already has a budget.'));
    render(<BudgetForm {...common} budget={foodBudget} onSubmit={onSubmit} />);
    await user.click(screen.getByRole('button', { name: 'Save budget' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This category already has a budget.',
    );
  });
});
