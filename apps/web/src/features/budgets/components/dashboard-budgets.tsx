'use client';

import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { useProfile } from '@/features/auth/hooks/use-profile';
import { useBudgetSummary } from '../hooks/use-budgets';
import { useCurrentBudgetMonth } from '../hooks/use-current-budget-month';
import { budgetMonthLabel } from '../utils/budget-display';
import { BudgetMoney } from './budget-money';
import { OverBudgetAlert } from './over-budget-alert';

export function DashboardBudgets() {
  const profile = useProfile();
  const month = useCurrentBudgetMonth(profile.data?.timeZone);
  const summary = useBudgetSummary(profile.data ? month : '');
  // Budget failure must not take down the existing all-time dashboard.
  if (profile.isError || summary.isError) {
    return (
      <Card>
        <p className="text-sm text-rose-700" role="status">
          Monthly budgets could not be loaded.{' '}
          <Link className="font-bold underline" href="/budgets">
            Open Budgets to retry
          </Link>
          .
        </p>
      </Card>
    );
  }
  if (!summary.data)
    return (
      <p className="text-sm text-slate-500" role="status">
        Loading monthly budgets...
      </p>
    );
  const data = summary.data;
  return (
    <section aria-label="Current month budgets" className="space-y-3">
      <Card className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-bold text-slate-950">Budgets · {budgetMonthLabel(month)}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {data.items.length ? (
              <>
                <BudgetMoney value={data.totalSpent} currency={data.currencyCode} /> of{' '}
                <BudgetMoney value={data.totalBudget} currency={data.currencyCode} /> spent in
                budgeted categories
              </>
            ) : (
              'Set monthly category limits to track spending before it grows.'
            )}
          </p>
        </div>
        <Link
          className="shrink-0 text-sm font-bold text-brand-700 focus-ring"
          href={`/budgets?month=${month}`}
        >
          {data.items.length ? 'Manage budgets' : 'Plan a budget'} →
        </Link>
      </Card>
      <OverBudgetAlert summary={data} showLink />
    </section>
  );
}
