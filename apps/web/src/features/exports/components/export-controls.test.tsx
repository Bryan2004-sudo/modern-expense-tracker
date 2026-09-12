import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ExportControls } from './export-controls';
import { apiDownload } from '@/lib/api/http-client';
jest.mock('@/lib/api/http-client', () => ({
  apiDownload: jest.fn(),
  queryString: (value: Record<string, string>) => `?${new URLSearchParams(value)}`,
}));
it('requests the full selected period and omits notes by default', async () => {
  (apiDownload as jest.Mock).mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' }));
  URL.createObjectURL = jest.fn().mockReturnValue('blob:test');
  URL.revokeObjectURL = jest.fn();
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  render(<ExportControls period="WEEKLY" date="2026-09-08" from="2026-09-07" to="2026-09-13" />);
  fireEvent.click(screen.getByRole('button', { name: 'PDF' }));
  await waitFor(() =>
    expect(apiDownload).toHaveBeenCalledWith(
      expect.stringContaining('includeNotes=false'),
      expect.any(AbortSignal),
    ),
  );
  expect((apiDownload as jest.Mock).mock.calls[0][0]).not.toContain('pageSize');
  click.mockRestore();
});
