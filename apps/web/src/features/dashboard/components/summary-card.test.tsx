import { render, screen } from '@testing-library/react';
import { WalletCards } from 'lucide-react';
import { SummaryCard } from './summary-card';

describe('SummaryCard', () => {
  it('presents the financial label, formatted value, and context', () => {
    render(
      <SummaryCard
        amount="82430.25"
        currency="PHP"
        icon={WalletCards}
        label="Total balance"
        supportingText="Active accounts combined"
      />,
    );

    expect(screen.getByText('Total balance')).toBeInTheDocument();
    expect(screen.getByText(/82,430\.25/)).toBeInTheDocument();
    expect(screen.getByText('Active accounts combined')).toBeInTheDocument();
  });

  it('turns a negative summary value red', () => {
    render(
      <SummaryCard
        amount="-10000"
        currency="PHP"
        icon={WalletCards}
        label="Total balance"
        supportingText="Active accounts combined"
      />,
    );

    expect(screen.getByText(/10,000\.00/)).toHaveClass('text-rose-600');
  });
});
