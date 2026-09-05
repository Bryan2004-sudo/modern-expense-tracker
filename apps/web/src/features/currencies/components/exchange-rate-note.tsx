import type { ExchangeRateStatus } from '@expense-tracker/contracts';
import { cn } from '@/lib/utils/cn';
import { formatDate } from '@/lib/utils/format';

interface ExchangeRateNoteProps {
  status: ExchangeRateStatus;
  effectiveDate: string;
  provider: string;
  className?: string;
  compact?: boolean;
}

const statusLabels: Record<ExchangeRateStatus, string> = {
  LATEST: 'Official provider rate',
  CACHED: 'Cached official rate',
  STALE: 'Older cached rate',
};

const statusClasses: Record<ExchangeRateStatus, string> = {
  LATEST: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  CACHED: 'bg-sky-50 text-sky-700 ring-sky-200',
  STALE: 'bg-amber-50 text-amber-800 ring-amber-200',
};

function providerLabel(provider: string): string {
  if (provider === 'IDENTITY') return 'Same currency';
  if (provider === 'FRANKFURTER') return 'Frankfurter daily rate';
  return provider.replaceAll('_', ' ').toLowerCase();
}

export function ExchangeRateNote({
  status,
  effectiveDate,
  provider,
  className,
  compact = false,
}: ExchangeRateNoteProps) {
  if (provider === 'IDENTITY') {
    return compact ? null : (
      <p className={cn('text-xs text-slate-500', className)}>Same-currency rate · 1:1</p>
    );
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-2 text-xs', className)}>
      <span
        className={cn(
          'inline-flex rounded-full px-2 py-1 font-semibold ring-1 ring-inset',
          statusClasses[status],
        )}
      >
        {statusLabels[status]}
      </span>
      <span className="text-slate-500">
        {formatDate(effectiveDate)}
        {compact ? '' : ` · ${providerLabel(provider)}`}
      </span>
    </div>
  );
}
