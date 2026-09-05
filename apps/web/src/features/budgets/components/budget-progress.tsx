import type { BudgetProgressDto } from '@expense-tracker/contracts';
import { cn } from '@/lib/utils/cn';
import { budgetPercentageLabel, formatBudgetMoney } from '../utils/budget-display';

export function BudgetProgress({ budget }: { budget: BudgetProgressDto }) {
  const cappedPercentage = Math.min(100, Math.max(0, budget.progressPercentage));
  const reached = /^0(?:\.0+)?$/.test(budget.remainingAmount);
  const status = budget.isOverBudget ? 'Over budget' : reached ? 'Budget reached' : 'Within budget';
  const percentage = budgetPercentageLabel(budget.progressPercentage);
  const description = `${percentage} used; ${status.toLowerCase()}. ${formatBudgetMoney(budget.spentAmount, budget.currencyCode)} spent of ${formatBudgetMoney(budget.amount, budget.currencyCode)}.`;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
        <span
          className={
            budget.isOverBudget ? 'text-rose-700' : reached ? 'text-amber-700' : 'text-brand-700'
          }
        >
          {status}
        </span>
        <span className="tabular-nums text-slate-600">{percentage} used</span>
      </div>
      <div
        aria-label={`${budget.category.name} budget usage`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={cappedPercentage}
        aria-valuetext={description}
        className="h-2.5 overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] motion-reduce:transition-none',
            budget.isOverBudget ? 'bg-rose-500' : reached ? 'bg-amber-500' : 'bg-brand-500',
          )}
          style={{ width: `${cappedPercentage}%` }}
        />
      </div>
    </div>
  );
}
