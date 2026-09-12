'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ScanLine, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/status';
import { DraftReview } from '@/features/transactions/components/draft-review';
import type { ReceiptSuggestion } from '../receipt-parser';
import { parseReceipt } from '../receipt-parser';
export function ReceiptScreen() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ReceiptSuggestion | null>(null);
  const [review, setReview] = useState(false);
  const [saved, setSaved] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!file) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function cancel() {
    controller.current?.abort();
    controller.current = null;
    setBusy(false);
  }
  async function scan() {
    if (!file || busy) return;
    const active = new AbortController();
    controller.current = active;
    setBusy(true);
    setError('');
    setResult(null);
    setProgress(0);
    setSaved(false);
    try {
      const { recognizeReceipt } = await import('../receipt-worker');
      const text = await recognizeReceipt(
        file,
        (value) => {
          if (!active.signal.aborted) setProgress(value);
        },
        active.signal,
      );
      if (!active.signal.aborted && controller.current === active) setResult(parseReceipt(text));
    } catch (caught: unknown) {
      if (!active.signal.aborted && controller.current === active)
        setError(
          caught instanceof Error
            ? caught.message
            : 'Recognition failed. Enter the receipt manually.',
        );
    } finally {
      if (controller.current === active) {
        controller.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-brand-700">
          Review before save
        </p>
        <h1 className="mt-2 text-3xl font-black">Scan a receipt</h1>
        <p className="mt-2 text-sm text-slate-500">
          Read a printed receipt on this device. Your image and extracted text are not uploaded or
          saved to the server.
        </p>
      </header>
      {saved ? (
        <Notice message="Expense saved. The receipt photo was not uploaded. You can view the transaction in your ledger." />
      ) : null}
      {review && result ? (
        <Card>
          <DraftReview
            draft={result.draft}
            onCancel={() => setReview(false)}
            onSaved={() => {
              setReview(false);
              setSaved(true);
              setResult(null);
              setFile(null);
            }}
          />
        </Card>
      ) : (
        <>
          <Card className="space-y-4">
            <label htmlFor="receipt-file" className="block text-sm font-bold">
              Receipt photo (PNG, JPEG, or WebP; up to 8 MB)
            </label>
            <input
              ref={fileInput}
              id="receipt-file"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={busy}
              className="block w-full min-w-0 rounded-xl border border-slate-200 p-3 text-sm"
              onChange={(event) => {
                cancel();
                const selected = event.target.files?.[0] ?? null;
                setResult(null);
                setSaved(false);
                if (
                  selected &&
                  (!['image/png', 'image/jpeg', 'image/webp'].includes(selected.type) ||
                    selected.size > 8 * 1024 * 1024 ||
                    selected.size === 0)
                ) {
                  setFile(null);
                  setError('Choose a PNG, JPEG, or WebP receipt up to 8 MB.');
                  return;
                }
                setFile(selected);
                setError('');
              }}
            />
            <p className="text-xs text-slate-500">
              English printed receipts work best. Keep the receipt flat, sharp, and well lit. No
              handwriting, PDFs, or HEIC. OCR assets load from this website only when needed.
            </p>
            {preview ? (
              <Image
                unoptimized
                src={preview}
                alt="Selected receipt preview, stored on this device only"
                width={800}
                height={600}
                className="max-h-72 w-full rounded-xl bg-slate-50 object-contain"
              />
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button disabled={!file || busy} onClick={() => void scan()}>
                <ScanLine className="h-4 w-4" />
                {busy ? 'Reading…' : 'Read receipt'}
              </Button>
              {busy ? (
                <Button variant="secondary" onClick={cancel}>
                  <X className="h-4 w-4" />
                  Cancel scan
                </Button>
              ) : file ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    cancel();
                    setFile(null);
                    setResult(null);
                    if (fileInput.current) fileInput.current.value = '';
                  }}
                >
                  Clear photo
                </Button>
              ) : null}
              <Link
                href="/transactions?new=true"
                className="inline-flex min-h-11 items-center px-3 text-sm font-bold text-brand-700 underline"
              >
                Enter manually
              </Link>
            </div>
            {busy ? (
              <div role="status">
                <p className="text-sm">
                  {progress
                    ? `Reading printed text: ${progress}%`
                    : 'Preparing OCR; the first scan can take longer…'}
                </p>
                <progress
                  className="mt-2 w-full"
                  max={100}
                  value={progress}
                  aria-label="Receipt recognition progress"
                />
              </div>
            ) : null}
            {error ? <Notice tone="error" message={error} /> : null}
          </Card>
          {result ? (
            <Card className="space-y-4">
              <h2 className="text-lg font-black">Suggested details — not a saved expense</h2>
              <dl className="grid gap-3 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-slate-500">Amount</dt>
                  <dd className="font-bold">{result.draft.amount ?? 'Needs review'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Currency</dt>
                  <dd>{result.draft.currencyCode ?? 'Select manually'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Date</dt>
                  <dd>{result.draft.occurredOn ?? 'Select manually'}</dd>
                </div>
              </dl>
              {result.draft.warnings.map((warning, index) => (
                <p className="text-sm text-amber-800" key={index}>
                  {warning}
                </p>
              ))}
              <details>
                <summary className="cursor-pointer text-sm font-semibold">
                  Review extracted text
                </summary>
                <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-xs">
                  {result.rawText || 'No text recognized.'}
                </pre>
              </details>
              <Button onClick={() => setReview(true)}>Review expense form</Button>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}
