import { render, screen } from '@testing-library/react';
import type { SavingsGoalDto } from '@expense-tracker/contracts';
import { GoalProgress } from './goal-progress';
const goal: SavingsGoalDto = {
  id: 'goal-a',
  name: 'Laptop',
  targetAmount: '1000',
  currentAmount: '400',
  remainingAmount: '600',
  progressPercentage: 40,
  isCompleted: false,
  currencyCode: 'PHP',
  targetDate: null,
  isArchived: false,
  contributionCount: 1,
  createdAt: '2026-09-01',
  updatedAt: '2026-09-01',
};
describe('savings progress display', () => {
  it('has an accessible numeric progress indicator', () => {
    render(<GoalProgress goal={goal} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
  });
  it('clamps visual progress without hiding overfunding', () => {
    render(
      <GoalProgress
        goal={{
          ...goal,
          currentAmount: '1100',
          remainingAmount: '0',
          progressPercentage: 110,
          isCompleted: true,
        }}
      />,
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByText(/110%/)).toBeInTheDocument();
  });
});
