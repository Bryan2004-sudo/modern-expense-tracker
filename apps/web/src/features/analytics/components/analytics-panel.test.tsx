jest.mock('@/features/insights/components/insights-panel', () => ({ InsightsPanel: () => null }));
jest.mock('@/features/exports/components/export-controls', () => ({ ExportControls: () => null }));
import { fireEvent, render, screen } from '@testing-library/react';
import { AnalyticsPanel } from './analytics-panel';
const mockAnalytics = jest.fn().mockReturnValue({
  isPending: false,
  isError: false,
  isFetching: false,
  data: {
    period: 'MONTHLY',
    from: '2026-09-01',
    to: '2026-09-30',
    currencyCode: 'PHP',
    transactionCount: 0,
    totalIncome: '0',
    totalExpense: '0',
    netCashFlow: '0',
    categories: [],
    trend: [],
  },
});
jest.mock('../hooks/use-analytics', () => ({
  useAnalytics: (...args: unknown[]) => mockAnalytics(...args),
}));
jest.mock('@/features/auth/hooks/use-profile', () => ({
  useProfile: () => ({ data: { baseCurrency: 'PHP', timeZone: 'Asia/Manila' } }),
}));
jest.mock(
  'next/dynamic',
  () => () =>
    function MockCharts() {
      return <div>Charts</div>;
    },
);
describe('shared chart period control', () => {
  it('opens monthly and changes both charts through one data request', () => {
    render(<AnalyticsPanel />);
    expect(screen.getByRole('button', { name: 'Monthly' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Weekly' }));
    expect(mockAnalytics).toHaveBeenLastCalledWith(
      'WEEKLY',
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Annual' }));
    expect(mockAnalytics).toHaveBeenLastCalledWith('ANNUAL', expect.stringMatching(/-01-01$/));
  });
  it('does not show invented chart data in an empty period', () => {
    render(<AnalyticsPanel />);
    expect(screen.getByText('No transactions for this period')).toBeInTheDocument();
    expect(screen.queryByText('Charts')).not.toBeInTheDocument();
  });
});
