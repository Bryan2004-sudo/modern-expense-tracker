'use client';
import { useEffect, useRef, useState } from 'react';
import type { ReportingPeriod } from '@expense-tracker/contracts';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/status';
import { apiDownload, queryString } from '@/lib/api/http-client';
export function ExportControls({
  period,
  date,
  from,
  to,
}: {
  period: ReportingPeriod;
  date: string;
  from: string;
  to: string;
}) {
  const [includeNotes, setIncludeNotes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setError('');
    return () => active.current?.abort();
  }, [period, date]);
  async function download(format: 'PDF' | 'XLSX') {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError('');
    try {
      const blob = await apiDownload(
        `/reports/export${queryString({ period, date, format, includeNotes: String(includeNotes) })}`,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Ledgerly-${period.toLowerCase()}-${from}-${to}.${format.toLowerCase()}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (caught: unknown) {
      if (!controller.signal.aborted)
        setError(
          caught instanceof Error
            ? caught.message
            : 'Report export failed. No partial file was saved.',
        );
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold">Export this reporting period</h3>
          <p className="mt-1 text-xs text-slate-500">
            {from} to {to} · all matching transactions, not just one table page.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void download('PDF')}
          >
            <Download className="h-4 w-4" />
            PDF
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void download('XLSX')}
          >
            <Download className="h-4 w-4" />
            Excel
          </Button>
        </div>
      </div>
      <label className="flex items-center gap-2 text-xs text-slate-600">
        <input
          type="checkbox"
          disabled={busy}
          checked={includeNotes}
          onChange={(event) => setIncludeNotes(event.target.checked)}
        />
        Include transaction notes (may contain private details)
      </label>
      <p className="text-xs text-slate-500">
        Transfers are listed but excluded from cash-flow totals. Limit: 10,000 rows per export; a
        larger request is rejected, never silently truncated. Downloaded files contain your
        financial data.
      </p>
      {busy ? (
        <p role="status" className="text-sm">
          Preparing your report…
        </p>
      ) : null}
      {error ? <Notice tone="error" message={error} /> : null}
    </div>
  );
}
