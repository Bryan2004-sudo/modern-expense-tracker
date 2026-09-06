'use client';
import { useState } from 'react';
import type { SavingsGoalDto, SavingsGoalContributionDto } from '@expense-tracker/contracts';
import { Button } from '@/components/ui/button';
import { Notice, LoadingState, EmptyState } from '@/components/ui/status';
import { BudgetMoney } from '@/features/budgets/components/budget-money';
import { Pagination } from '@/features/shared/pagination';
import { useSavingsAction, useSavingsHistory } from '../hooks/use-savings';
export function ContributionHistory({ goal }: { goal: SavingsGoalDto }) {
  const [page, setPage] = useState(1);
  const [removing, setRemoving] = useState<SavingsGoalContributionDto | null>(null);
  const [error, setError] = useState('');
  const query = useSavingsHistory(goal.id, page);
  const mutation = useSavingsAction();
  async function remove() {
    if (!removing) return;
    setError('');
    try {
      await mutation.mutateAsync({ kind: 'remove', id: goal.id, contributionId: removing.id });
      setRemoving(null);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The contribution could not be removed.');
    }
  }
  if (query.isPending) return <LoadingState label="Loading contributions…" />;
  if (query.isError || !query.data)
    return (
      <Notice tone="error" message={query.error?.message ?? 'Contributions could not be loaded.'} />
    );
  return (
    <div className="space-y-4">
      <p className="text-xs leading-5 text-slate-500">
        Removing an entry reduces goal progress only. Linked transfers remain in the ledger.
        Deleting a linked transfer from Transactions also removes its goal contribution.
      </p>
      {error ? <Notice tone="error" message={error} /> : null}
      {removing ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
          <p className="text-sm text-rose-800">
            Remove <BudgetMoney value={removing.amount} currency={goal.currencyCode} /> from this
            goal’s progress? No ledger transaction will be deleted.
          </p>
          <div className="mt-3 flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={mutation.isPending}
              onClick={() => setRemoving(null)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={mutation.isPending}
              onClick={() => void remove()}
            >
              Remove contribution
            </Button>
          </div>
        </div>
      ) : null}
      {query.data.items.length === 0 ? (
        <EmptyState
          title="No contributions yet"
          description="Add progress or link a real transfer to start saving toward this goal."
        />
      ) : (
        query.data.items.map((item) => (
          <div key={item.id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <BudgetMoney
                  className="text-lg font-bold"
                  value={item.amount}
                  currency={goal.currencyCode}
                />
                <p className="mt-1 text-xs text-slate-500">
                  {item.contributedOn} · {item.transactionId ? 'Linked transfer' : 'Progress only'}
                </p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                disabled={mutation.isPending}
                onClick={() => setRemoving(item)}
              >
                Remove
              </Button>
            </div>
            {item.sourceCurrencyCode !== goal.currencyCode ? (
              <p className="mt-2 text-xs text-slate-500">
                Original:{' '}
                <BudgetMoney value={item.sourceAmount} currency={item.sourceCurrencyCode} /> · Rate
                date {item.exchangeRateEffectiveOn}
              </p>
            ) : null}
            {item.notes ? (
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{item.notes}</p>
            ) : null}
          </div>
        ))
      )}
      <Pagination meta={query.data.meta} onPage={setPage} disabled={query.isFetching} />
    </div>
  );
}
