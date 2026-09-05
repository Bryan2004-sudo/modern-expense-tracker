import { render, screen } from '@testing-library/react';
import { OverBudgetAlert } from './over-budget-alert';
import { foodBudget, summaryFixture } from './budget.fixtures';

describe('OverBudgetAlert', () => {
  it('does not show a warning for a budget that has not been exceeded', () => {
    render(<OverBudgetAlert summary={summaryFixture()} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
  it('warns about the category even if other unused limits keep total remaining positive', () => {
    const budget = {
      ...foodBudget,
      spentAmount: '9000',
      remainingAmount: '-1000',
      overBudgetAmount: '1000',
      isOverBudget: true,
      progressPercentage: 112.5,
    };
    render(
      <OverBudgetAlert
        summary={summaryFixture({
          items: [budget],
          totalRemaining: '2000',
          totalOverBudget: '1000',
          overBudgetCount: 1,
        })}
        showLink
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('1 category is over budget');
    expect(screen.getByRole('status')).toHaveTextContent('Food and Dining');
    expect(screen.getByRole('link', { name: 'Review monthly budgets' })).toHaveAttribute(
      'href',
      '/budgets?month=2026-09',
    );
  });
});
