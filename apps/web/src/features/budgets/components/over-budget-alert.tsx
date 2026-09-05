import type { BudgetSummaryDto } from '@expense-tracker/contracts';
import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { BudgetMoney } from './budget-money';

export function OverBudgetAlert({
  summary,
  showLink = false,
}: {
  summary: BudgetSummaryDto;
  showLink?: boolean;
}) {
  if (summary.overBudgetCount === 0) return null;
  const exceeded = summary.items.filter((item) => item.isOverBudget);
  return (
    <aside
      aria-label="Over-budget warning"
      className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900"
      role="status"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">
            {summary.overBudgetCount}{' '}
            {summary.overBudgetCount === 1 ? 'category is' : 'categories are'} over budget
          </p>
          <p className="mt-1 text-sm">
            Combined category overspend:{' '}
            <BudgetMoney
              value={summary.totalOverBudget}
              currency={summary.currencyCode}
              className="font-bold"
            />
            . Unused limits in other categories do not cancel these warnings.
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {exceeded.map((budget) => (
              <li key={budget.id}>
                {budget.category.name}:{' '}
                <BudgetMoney value={budget.overBudgetAmount} currency={budget.currencyCode} /> over
              </li>
            ))}
          </ul>
          {showLink ? (
            <Link
              className="mt-3 inline-block text-sm font-bold underline focus-ring"
              href={`/budgets?month=${summary.month}`}
            >
              Review monthly budgets
            </Link>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
