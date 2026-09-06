'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { LoadingState, Notice, EmptyState } from '@/components/ui/status';
import { Pagination } from '@/features/shared/pagination';
import { useRecurringHistory } from '../hooks/use-recurring';
export function RecurringHistory({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const query = useRecurringHistory(id, page);
  if (query.isPending) return <LoadingState label="Loading occurrence history…" />;
  if (query.isError || !query.data)
    return <Notice tone="error" message={query.error?.message ?? 'History could not be loaded.'} />;
  return (
    <div className="space-y-3">
      {query.data.items.length === 0 ? (
        <EmptyState
          title="No occurrences yet"
          description="An occurrence appears when the schedule is processed. Future dates are not recorded early."
        />
      ) : (
        query.data.items.map((item) => (
          <div key={item.id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-semibold">{item.scheduledFor}</span>
              <Badge tone={item.status === 'FAILED' ? 'expense' : 'neutral'}>{item.status}</Badge>
            </div>
            <p className="mt-2 text-xs text-slate-500">Attempts: {item.attemptCount}</p>
            {item.failureMessage ? (
              <p role="status" className="mt-2 text-sm text-rose-700">
                {item.failureMessage}
              </p>
            ) : null}
            {item.transactionId ? (
              <Link
                className="mt-2 inline-block text-sm font-semibold text-brand-700"
                href={'/transactions'}
              >
                View transactions
              </Link>
            ) : item.status === 'GENERATED' ? (
              <p className="mt-2 text-xs text-slate-500">
                The generated transaction was deleted. It will not be generated again.
              </p>
            ) : null}
          </div>
        ))
      )}
      <Pagination meta={query.data.meta} onPage={setPage} disabled={query.isFetching} />
    </div>
  );
}
