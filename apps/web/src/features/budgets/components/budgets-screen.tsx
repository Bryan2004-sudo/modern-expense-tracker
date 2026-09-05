'use client';

import {
  createBudgetSchema,
  budgetMonthSchema,
  type BudgetProgressDto,
  type CreateBudgetInput,
  type UpdateBudgetInput,
} from '@expense-tracker/contracts';
import { Plus, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState, LoadingState, Notice } from '@/components/ui/status';
import { useProfile } from '@/features/auth/hooks/use-profile';
import { useCategories } from '@/features/categories/hooks/use-categories';
import {
  useBudgetSummary,
  useCreateBudget,
  useUpdateBudget,
  useDeleteBudget,
} from '../hooks/use-budgets';
import { useCurrentBudgetMonth } from '../hooks/use-current-budget-month';
import { budgetMonthLabel } from '../utils/budget-display';
import { BudgetCard } from './budget-card';
import { BudgetDialog } from './budget-dialog';
import { BudgetForm } from './budget-form';
import { BudgetMoney } from './budget-money';
import { OverBudgetAlert } from './over-budget-alert';

export function BudgetsScreen() {
  const router = useRouter();
  const search = useSearchParams();
  const profile = useProfile();
  const currentMonth = useCurrentBudgetMonth(profile.data?.timeZone);
  const monthParameter = search.get('month');
  const parsedMonth = budgetMonthSchema.safeParse(monthParameter);
  const month = parsedMonth.success ? parsedMonth.data : currentMonth;
  const summary = useBudgetSummary(profile.data ? month : '');
  const categories = useCategories(false, 'EXPENSE');
  const createMutation = useCreateBudget();
  const updateMutation = useUpdateBudget();
  const deleteMutation = useDeleteBudget();
  const [editing, setEditing] = useState<BudgetProgressDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<BudgetProgressDto | null>(null);
  const [notice, setNotice] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const submitting = createMutation.isPending || updateMutation.isPending;

  function selectMonth(value: string): void {
    if (!budgetMonthSchema.safeParse(value).success) return;
    setNotice('');
    router.replace(`/budgets?month=${value}`, { scroll: false });
  }
  function openCreate(): void {
    setEditing(null);
    setNotice('');
    setFormOpen(true);
  }
  function openEdit(budget: BudgetProgressDto): void {
    setEditing(budget);
    setNotice('');
    setFormOpen(true);
  }
  async function save(input: CreateBudgetInput | UpdateBudgetInput): Promise<void> {
    if (editing)
      await updateMutation.mutateAsync({ id: editing.id, input: { amount: input.amount } });
    else await createMutation.mutateAsync(createBudgetSchema.parse(input));
    setFormOpen(false);
    setNotice(
      editing
        ? 'Budget updated. Spending was recalculated from your transactions.'
        : 'Monthly budget created. Existing expenses in this month are included.',
    );
  }
  async function remove(): Promise<void> {
    if (!deleting || deleteMutation.isPending) return;
    setDeleteError('');
    try {
      await deleteMutation.mutateAsync(deleting.id);
      setDeleting(null);
      setNotice('Budget deleted. Your transactions and balances were not changed.');
    } catch (caught: unknown) {
      setDeleteError(caught instanceof Error ? caught.message : 'The budget could not be deleted.');
    }
  }
  const data = summary.data;
  const canCreate = Boolean(data && !summary.isError && categories.data && !categories.isError);

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-brand-700">
            Monthly planning
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-950">Budgets</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Give each expense category a monthly limit. Progress uses saved historical{' '}
            {data?.currencyCode ?? profile.data?.baseCurrency ?? ''} amounts, not today's exchange
            rates.
          </p>
        </div>
        <Button disabled={!canCreate} onClick={openCreate}>
          <Plus className="h-4 w-4" />
          New budget
        </Button>
      </header>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label className="block text-sm font-semibold text-slate-700" htmlFor="budget-month">
            Budget month
          </label>
          <Input
            className="w-auto"
            id="budget-month"
            max="9999-12"
            min="0001-01"
            onChange={(event) => selectMonth(event.target.value)}
            type="month"
            value={month}
          />
        </div>
        <Button onClick={() => selectMonth(currentMonth)} variant="secondary">
          This month
        </Button>
        <p className="text-xs text-slate-500 sm:ml-auto">
          Current month follows {profile.data?.timeZone ?? 'your profile time zone'}.
        </p>
      </div>
      {monthParameter !== null && !parsedMonth.success ? (
        <p className="text-sm text-amber-800" role="status">
          The link had an invalid month. Showing your current month instead.
        </p>
      ) : null}
      {notice ? (
        <div role="status">
          <Notice message={notice} />
        </div>
      ) : null}
      {profile.isError || summary.isError ? (
        <div role="alert">
          <Notice
            message={
              summary.error instanceof Error
                ? summary.error.message
                : profile.error instanceof Error
                  ? profile.error.message
                  : 'Monthly budgets could not be loaded.'
            }
            tone="error"
          />
          <Button
            className="mt-3"
            onClick={() => {
              void profile.refetch();
              if (profile.data) void summary.refetch();
            }}
            variant="secondary"
          >
            Retry budgets
          </Button>
        </div>
      ) : null}
      {categories.isError ? (
        <div role="alert">
          <Notice
            message="Expense categories could not be loaded. Existing budgets are still available; retry before creating a new budget."
            tone="error"
          />
          <Button className="mt-2" onClick={() => void categories.refetch()} variant="secondary">
            Retry categories
          </Button>
        </div>
      ) : null}
      {!data && !summary.isError && !profile.isError ? (
        <LoadingState label="Loading monthly budgets..." />
      ) : null}
      {data && !summary.isError ? (
        <>
          <section
            aria-label="Monthly budget totals"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Card>
              <p className="text-sm font-semibold text-slate-500">Planned limits</p>
              <p className="mt-2 break-words text-2xl font-black">
                <BudgetMoney value={data.totalBudget} currency={data.currencyCode} />
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {data.items.length} budgeted {data.items.length === 1 ? 'category' : 'categories'}
              </p>
            </Card>
            <Card>
              <p className="text-sm font-semibold text-slate-500">Spent in budgeted categories</p>
              <p className="mt-2 break-words text-2xl font-black">
                <BudgetMoney value={data.totalSpent} currency={data.currencyCode} />
              </p>
              <p className="mt-2 text-xs text-slate-500">Historical expense snapshots only</p>
            </Card>
            <Card>
              <p className="text-sm font-semibold text-slate-500">Remaining overall</p>
              <p className="mt-2 break-words text-2xl font-black">
                <BudgetMoney value={data.totalRemaining} currency={data.currencyCode} />
              </p>
              <p className="mt-2 text-xs text-slate-500">Unused limits minus overspending</p>
            </Card>
            <Card>
              <p className="text-sm font-semibold text-slate-500">Categories over budget</p>
              <p
                className={`mt-2 text-2xl font-black ${data.overBudgetCount ? 'text-rose-600' : 'text-brand-700'}`}
              >
                {data.overBudgetCount}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Exactly reaching a limit is not overspending
              </p>
            </Card>
          </section>
          <OverBudgetAlert summary={data} />
          {data.items.length === 0 ? (
            <EmptyState
              title={`No budgets for ${budgetMonthLabel(month)}`}
              description="Start with one category, such as Food and Dining. Creating a budget includes expenses already recorded for that month and does not move money."
              action={
                <Button disabled={!canCreate} onClick={openCreate}>
                  <SlidersHorizontal className="h-4 w-4" />
                  Create your first budget
                </Button>
              }
            />
          ) : (
            <section
              aria-label="Category budgets"
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            >
              {data.items.map((budget) => (
                <BudgetCard
                  key={budget.id}
                  budget={budget}
                  onEdit={() => openEdit(budget)}
                  onDelete={() => {
                    setDeleting(budget);
                    setDeleteError('');
                  }}
                />
              ))}
            </section>
          )}
          <p className="text-xs leading-5 text-slate-500">
            Expenses in categories without a budget are not included above. Transfers and income
            never count toward limits. Archived accounts and categories retain their historical
            spending.
          </p>
        </>
      ) : null}
      <BudgetDialog
        busy={submitting}
        onClose={() => setFormOpen(false)}
        open={formOpen}
        title={editing ? 'Edit monthly budget' : 'Create monthly budget'}
      >
        {data ? (
          <BudgetForm
            budget={editing ?? undefined}
            budgetedCategoryIds={data.items.map((budget) => budget.category.id)}
            categories={categories.data ?? []}
            currencyCode={data.currencyCode}
            key={editing?.id ?? month}
            month={editing?.monthStart.slice(0, 7) ?? month}
            onCancel={() => setFormOpen(false)}
            onSubmit={save}
            submitting={submitting}
          />
        ) : null}
      </BudgetDialog>
      <BudgetDialog
        busy={deleteMutation.isPending}
        onClose={() => setDeleting(null)}
        open={deleting !== null}
        title="Delete monthly budget?"
      >
        <p className="text-sm leading-6 text-slate-600">
          Remove the limit for <strong>{deleting?.category.name}</strong>
          {deleting ? ` in ${budgetMonthLabel(deleting.monthStart.slice(0, 7))}` : ''}? Your
          category, transactions, and account balances will remain unchanged.
        </p>
        {deleteError ? (
          <p className="mt-3 text-sm text-rose-700" role="alert">
            {deleteError}
          </p>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button
            disabled={deleteMutation.isPending}
            onClick={() => setDeleting(null)}
            variant="secondary"
          >
            Cancel
          </Button>
          <Button
            disabled={deleteMutation.isPending}
            onClick={() => void remove()}
            variant="danger"
          >
            {deleteMutation.isPending ? 'Deleting...' : 'Delete budget'}
          </Button>
        </div>
      </BudgetDialog>
    </div>
  );
}
