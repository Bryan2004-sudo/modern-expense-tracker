import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BudgetDialog } from './budget-dialog';

describe('BudgetDialog', () => {
  it('has a name, traps focus, and handles Escape', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    render(
      <BudgetDialog open title="Create monthly budget" onClose={onClose}>
        <button>Last action</button>
      </BudgetDialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Create monthly budget' })).toBeInTheDocument();
    screen.getByRole('button', { name: 'Last action' }).focus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('does not dismiss while a mutation is pending', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    render(
      <BudgetDialog open busy title="Saving" onClose={onClose}>
        <p>Please wait</p>
      </BudgetDialog>,
    );
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Close dialog' })).toBeDisabled();
  });
});
