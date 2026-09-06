import type { SavingsGoalDto } from '@expense-tracker/contracts';
import { BudgetMoney } from '@/features/budgets/components/budget-money';
export function GoalProgress({
  goal,
}: {
  goal: Pick<
    SavingsGoalDto,
    | 'name'
    | 'currentAmount'
    | 'targetAmount'
    | 'remainingAmount'
    | 'currencyCode'
    | 'progressPercentage'
    | 'isCompleted'
  >;
}) {
  const progress = Math.min(100, Math.max(0, goal.progressPercentage));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <BudgetMoney
          value={goal.currentAmount}
          currency={goal.currencyCode}
          className="text-2xl font-black text-slate-950"
        />
        <span className="text-sm font-semibold text-slate-500">
          {goal.progressPercentage.toLocaleString(undefined, { maximumFractionDigits: 2 })}% saved
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${goal.name} savings progress`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        aria-valuetext={`${goal.progressPercentage}% saved`}
        className="h-3 overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className={`h-full rounded-full transition-all ${goal.isCompleted ? 'bg-emerald-500' : 'bg-brand-500'}`}
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
        <span>
          Target: <BudgetMoney value={goal.targetAmount} currency={goal.currencyCode} />
        </span>
        <span>
          {goal.isCompleted ? (
            'Goal reached'
          ) : (
            <>
              Remaining: <BudgetMoney value={goal.remainingAmount} currency={goal.currencyCode} />
            </>
          )}
        </span>
      </div>
    </div>
  );
}
