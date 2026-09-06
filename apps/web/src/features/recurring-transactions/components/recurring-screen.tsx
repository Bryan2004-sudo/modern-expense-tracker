'use client';
import { useState } from 'react';
import { Plus, Play, Repeat2 } from 'lucide-react';
import type {
  CreateRecurringTransactionInput,
  RecurringTransactionDto,
} from '@expense-tracker/contracts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { LoadingState, EmptyState, Notice } from '@/components/ui/status';
import { BudgetMoney } from '@/features/budgets/components/budget-money';
import { useAccounts } from '@/features/accounts/hooks/use-accounts';
import { useCategories } from '@/features/categories/hooks/use-categories';
import { useProfile } from '@/features/auth/hooks/use-profile';
import { PageHeading } from '@/features/shared/page-heading';
import { Pagination } from '@/features/shared/pagination';
import { useRecurring, useRecurringAction, useRunDue } from '../hooks/use-recurring';
import { RecurringForm } from './recurring-form';
import { RecurringHistory } from './recurring-history';
export function RecurringScreen() {
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<RecurringTransactionDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [history, setHistory] = useState<RecurringTransactionDto | null>(null);
  const [stopping, setStopping] = useState<RecurringTransactionDto | null>(null);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const schedules = useRecurring(page, status === 'ALL' ? undefined : status);
  const accounts = useAccounts(true);
  const categories = useCategories(true);
  const profile = useProfile();
  const mutation = useRecurringAction();
  const run = useRunDue();
  const busy = mutation.isPending || run.isPending;
  const zone = profile.data?.timeZone ?? 'UTC';
  async function save(input: CreateRecurringTransactionInput) {
    await mutation.mutateAsync(
      editing ? { kind: 'update', id: editing.id, input } : { kind: 'create', input },
    );
    setFormOpen(false);
    setMessage('Schedule saved. Due dates are processed by the server.');
  }
  async function change(item: RecurringTransactionDto, kind: 'pause' | 'resume' | 'stop') {
    setFailure('');
    setMessage('');
    try {
      await mutation.mutateAsync({ kind, id: item.id });
      setStopping(null);
    } catch (error: unknown) {
      setFailure(error instanceof Error ? error.message : 'The schedule could not be changed.');
    }
  }
  async function processDue() {
    setFailure('');
    setMessage('');
    try {
      const result = await run.mutateAsync();
      setMessage(
        `${result.generated} transaction(s) generated. ${result.skipped} already handled or changed.${result.hasMore ? ' More overdue dates remain; the next batch will continue.' : ''}`,
      );
      if (result.failed)
        setFailure(
          `${result.failed} occurrence(s) failed. Open History on the affected schedule to see why. No duplicate transactions were created.`,
        );
    } catch (error: unknown) {
      setFailure(error instanceof Error ? error.message : 'The due-date job could not run.');
    }
  }
  return (
    <div className="space-y-6">
      <PageHeading
        eyebrow="Automate"
        title="Recurring transactions"
        description="Schedule rent, subscriptions, income, or transfers. Only due dates become ledger transactions; retries never duplicate an occurrence."
        actions={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => void processDue()}>
              <Play className="h-4 w-4" />
              {run.isPending ? 'Processing…' : 'Process due now'}
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New schedule
            </Button>
          </>
        }
      />
      <p className="rounded-2xl border border-brand-100 bg-brand-50 p-4 text-sm leading-6 text-brand-800">
        Automatic generation runs while the API is running, and catches up after downtime. For a
        hosted app, the included scheduled workflow can wake the API. Check each schedule’s time
        zone; your default is {zone}.
      </p>
      {message ? <Notice message={message} /> : null}
      {failure ? <Notice tone="error" message={failure} /> : null}
      <div className="max-w-xs">
        <label className="mb-2 block text-sm font-semibold" htmlFor="schedule-status">
          Show schedules
        </label>
        <Select
          id="schedule-status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PAUSED">Paused</option>
          <option value="COMPLETED">Completed / stopped</option>
        </Select>
      </div>
      {schedules.isPending ? (
        <LoadingState label="Loading schedules…" />
      ) : schedules.isError ? (
        <Notice
          tone="error"
          message={schedules.error?.message ?? 'The request could not be completed.'}
        />
      ) : schedules.data?.items.length === 0 ? (
        <EmptyState
          title="No schedules in this view"
          description="Start with a repeating expense or income. You can pause it whenever plans change."
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {schedules.data?.items.map((item) => (
            <Card key={item.id} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Repeat2 className="h-4 w-4 shrink-0 text-brand-600" />
                    <h2 className="truncate text-lg font-bold">
                      {item.notes || item.categoryName || 'Account transfer'}
                    </h2>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {item.accountName}
                    {item.destinationAccountName ? ` → ${item.destinationAccountName}` : ''}
                  </p>
                </div>
                <Badge>{item.status}</Badge>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <BudgetMoney
                  className={`text-2xl font-black ${item.type === 'EXPENSE' ? 'text-rose-600' : 'text-slate-950'}`}
                  value={item.amount}
                  currency={item.currencyCode}
                />
                <span className="text-xs font-semibold text-slate-500">{item.type}</span>
              </div>
              <p className="text-sm text-slate-600">
                Every {item.interval}{' '}
                {item.frequency
                  .toLowerCase()
                  .replace('daily', 'day')
                  .replace('weekly', 'week')
                  .replace('monthly', 'month')
                  .replace('yearly', 'year')}
                {item.interval > 1 ? 's' : ''} · {item.timeZone}
              </p>
              <p className="text-sm text-slate-500">
                {item.nextScheduledOn
                  ? `Next scheduled date: ${item.nextScheduledOn}`
                  : 'No further transactions scheduled.'}
                {item.endOn ? ` · Ends ${item.endOn}` : ''}
              </p>
              {item.lastFailure ? (
                <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
                  {item.lastFailure}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setEditing(item);
                    setFormOpen(true);
                  }}
                >
                  Edit
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setHistory(item)}>
                  History
                </Button>
                {item.status !== 'COMPLETED' ? (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        void change(item, item.status === 'ACTIVE' ? 'pause' : 'resume')
                      }
                    >
                      {item.status === 'ACTIVE' ? 'Pause' : 'Resume & catch up'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setStopping(item)}
                    >
                      Stop
                    </Button>
                  </>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}
      {schedules.data ? (
        <Pagination meta={schedules.data.meta} onPage={setPage} disabled={schedules.isFetching} />
      ) : null}
      <Modal
        open={formOpen}
        title={editing ? 'Edit recurring transaction' : 'New recurring transaction'}
        onClose={() => {
          if (!busy) setFormOpen(false);
        }}
      >
        {formOpen ? (
          accounts.isPending || categories.isPending || profile.isPending ? (
            <LoadingState />
          ) : accounts.isError || categories.isError || profile.isError ? (
            <Notice
              tone="error"
              message="Accounts, categories, or profile could not be loaded. Close this dialog and retry."
            />
          ) : (
            <RecurringForm
              key={editing?.id ?? 'new'}
              schedule={editing ?? undefined}
              accounts={accounts.data ?? []}
              categories={categories.data ?? []}
              defaultTimeZone={zone}
              busy={busy}
              onCancel={() => setFormOpen(false)}
              onSave={save}
            />
          )
        ) : null}
      </Modal>
      <Modal open={Boolean(history)} title="Occurrence history" onClose={() => setHistory(null)}>
        {history ? <RecurringHistory key={history.id} id={history.id} /> : null}
      </Modal>
      <Modal
        open={Boolean(stopping)}
        title="Stop this schedule?"
        description="Future generation will stop. Existing transactions and occurrence history will remain saved."
        onClose={() => {
          if (!busy) setStopping(null);
        }}
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => setStopping(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => {
              if (stopping) void change(stopping, 'stop');
            }}
          >
            Stop schedule
          </Button>
        </div>
      </Modal>
    </div>
  );
}
