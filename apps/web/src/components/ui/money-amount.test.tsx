import { render, screen } from '@testing-library/react';
import { MoneyAmount } from './money-amount';

describe('MoneyAmount', () => {
  it('automatically turns a negative value red', () => {
    render(
      <MoneyAmount
        className="font-black text-slate-900"
        currency="PHP"
        data-testid="money"
        value="-10000"
      />,
    );

    const amount = screen.getByTestId('money');

    expect(amount).toHaveClass('text-rose-600');
    expect(amount).not.toHaveClass('text-slate-900');
    expect(amount).toHaveAttribute('data-negative', 'true');
    expect(amount.textContent).toContain('10,000.00');
    expect(amount.textContent).toMatch(/-/);
  });

  it('can display an expense as a negative red amount', () => {
    render(<MoneyAmount currency="PHP" data-testid="expense" sign="negative" value="250" />);

    const amount = screen.getByTestId('expense');

    expect(amount).toHaveClass('text-rose-600');
    expect(amount.textContent).toContain('250.00');
    expect(amount.textContent).toMatch(/-/);
  });

  it('keeps zero and positive values in the inherited color', () => {
    render(<MoneyAmount currency="PHP" data-testid="money" value="10000" />);

    const amount = screen.getByTestId('money');

    expect(amount).not.toHaveClass('text-rose-600');
    expect(amount).not.toHaveAttribute('data-negative');
  });
});
