import { render, screen } from '@testing-library/react';
import { ExchangeRateNote } from './exchange-rate-note';

describe('ExchangeRateNote', () => {
  it.each([
    ['LATEST', 'Official provider rate'],
    ['CACHED', 'Cached official rate'],
    ['STALE', 'Older cached rate'],
  ] as const)('shows the %s rate status', (status, label) => {
    render(<ExchangeRateNote effectiveDate="2026-09-04" provider="FRANKFURTER" status={status} />);

    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByText(/Frankfurter daily rate/)).toBeInTheDocument();
  });

  it('labels same-currency conversion without an external provider', () => {
    render(<ExchangeRateNote effectiveDate="2026-09-04" provider="IDENTITY" status="LATEST" />);

    expect(screen.getByText('Same-currency rate · 1:1')).toBeInTheDocument();
  });
});
