import { render, screen } from '@testing-library/react';
import { WalletCards } from 'lucide-react';
import { SummaryCard } from './summary-card';

describe('SummaryCard', () => {
  it('presents the financial label, formatted value, and context', () => {
    render(
      <SummaryCard
        icon={WalletCards}
        label="Total balance"
        supportingText="Active accounts combined"
        value="₱82,430.25"
      />,
    );

    expect(screen.getByText('Total balance')).toBeInTheDocument();
    expect(screen.getByText('₱82,430.25')).toBeInTheDocument();
    expect(screen.getByText('Active accounts combined')).toBeInTheDocument();
  });
});
