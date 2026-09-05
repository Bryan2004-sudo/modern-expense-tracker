'use client';

import { ArrowRight, LoaderCircle } from 'lucide-react';
import { MoneyAmount } from '@/components/ui/money-amount';
import { useCurrencyConversion } from '@/features/currencies/hooks/use-currencies';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { ExchangeRateNote } from './exchange-rate-note';

interface CurrencyConversionPreviewProps {
  amount: string;
  sourceCurrencyCode?: string;
  targetCurrencyCode?: string;
  effectiveOn?: string;
}

const VALID_AMOUNT_PATTERN = /^\d{1,15}(?:\.\d{1,4})?$/;

export function CurrencyConversionPreview({
  amount,
  sourceCurrencyCode,
  targetCurrencyCode,
  effectiveOn,
}: CurrencyConversionPreviewProps) {
  const debouncedAmount = useDebouncedValue(amount.trim(), 350);
  const source = sourceCurrencyCode?.trim().toUpperCase();
  const target = targetCurrencyCode?.trim().toUpperCase();
  const validAmount = VALID_AMOUNT_PATTERN.test(debouncedAmount) && Number(debouncedAmount) > 0;
  const sameCurrency = Boolean(source && target && source === target);
  const request =
    validAmount && source && target && !sameCurrency
      ? {
          amount: debouncedAmount,
          source,
          target,
          ...(effectiveOn ? { effectiveOn } : {}),
        }
      : null;
  const conversion = useCurrencyConversion(request);

  if (!validAmount || !source || !target) return null;

  if (sameCurrency) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        No conversion is required because both accounts use {source}.
      </div>
    );
  }

  if (conversion.isLoading || conversion.isFetching) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
        <LoaderCircle className="h-4 w-4 animate-spin" /> Checking the official rate…
      </div>
    );
  }

  if (conversion.isError || !conversion.data) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        {conversion.error instanceof Error
          ? conversion.error.message
          : 'The conversion preview is temporarily unavailable.'}
      </div>
    );
  }

  const data = conversion.data;
  return (
    <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800">
        <MoneyAmount currency={data.sourceCurrencyCode} value={data.sourceAmount} />
        <ArrowRight className="h-4 w-4 text-slate-400" />
        <MoneyAmount currency={data.targetCurrencyCode} value={data.targetAmount} />
      </div>
      <p className="mt-1 text-xs text-slate-500">
        1 {data.sourceCurrencyCode} ={' '}
        {Number(data.rate).toLocaleString(undefined, {
          maximumFractionDigits: 6,
        })}{' '}
        {data.targetCurrencyCode}
      </p>
      <ExchangeRateNote
        className="mt-2"
        effectiveDate={data.effectiveDate}
        provider={data.provider}
        status={data.status}
      />
    </div>
  );
}
