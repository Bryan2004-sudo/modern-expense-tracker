import { render, screen } from '@testing-library/react';
import { BudgetProgress } from './budget-progress';
import { BudgetMoney } from './budget-money';
import { foodBudget } from './budget.fixtures';

describe('BudgetProgress', () => {
  it('renders an accessible 75% progress indicator', () => {
    render(<BudgetProgress budget={foodBudget} />);
    expect(
      screen.getByRole('progressbar', { name: 'Food and Dining budget usage' }),
    ).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByText('75% used')).toBeInTheDocument();
    expect(screen.getByText('Within budget')).toBeInTheDocument();
  });
  it('clamps the bar at 100 but keeps the actual overspend visible', () => {
    render(
      <BudgetProgress
        budget={{
          ...foodBudget,
          spentAmount: '9000',
          remainingAmount: '-1000',
          overBudgetAmount: '1000',
          progressPercentage: 112.5,
          isOverBudget: true,
        }}
      />,
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('112.5%'),
    );
    expect(screen.getByText('112.5% used')).toBeInTheDocument();
    expect(screen.getByText('Over budget')).toBeInTheDocument();
  });
  it('distinguishes exactly reached from exceeded', () => {
    render(
      <BudgetProgress
        budget={{
          ...foodBudget,
          spentAmount: '8000',
          remainingAmount: '0.0000',
          progressPercentage: 100,
        }}
      />,
    );
    expect(screen.getByText('Budget reached')).toBeInTheDocument();
    expect(screen.queryByText('Over budget')).not.toBeInTheDocument();
  });
  it('shows negative remaining money in red', () => {
    const { container } = render(<BudgetMoney value="-0.0001" currency="USD" />);
    expect(container.firstChild).toHaveClass('text-rose-600');
    expect(container.textContent).toContain('0.0001');
  });
});
