import type { BudgetProgressDto } from '@expense-tracker/contracts';
import { Pencil, Tags, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { BudgetMoney } from './budget-money';
import { BudgetProgress } from './budget-progress';

export function BudgetCard({
  budget,
  onEdit,
  onDelete,
}: {
  budget: BudgetProgressDto;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <Card className={budget.isOverBudget ? 'border-rose-200' : ''}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Tags aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-600" />
            <h2 className="break-words font-bold text-slate-950">{budget.category.name}</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">Monthly limit · {budget.currencyCode}</p>
        </div>
        {budget.category.isArchived ? <Badge tone="archived">Archived category</Badge> : null}
      </div>
      <p className="mt-5 break-words text-2xl font-black text-slate-950">
        <BudgetMoney value={budget.amount} currency={budget.currencyCode} />
      </p>
      <div className="mt-5">
        <BudgetProgress budget={budget} />
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Spent</dt>
          <dd className="mt-1 font-bold">
            <BudgetMoney value={budget.spentAmount} currency={budget.currencyCode} />
          </dd>
        </div>
        <div className="text-right">
          <dt className="text-xs text-slate-500">
            {budget.isOverBudget ? 'Over budget by' : 'Remaining'}
          </dt>
          <dd className="mt-1 font-bold">
            <BudgetMoney
              className={budget.isOverBudget ? 'text-rose-600' : ''}
              value={budget.isOverBudget ? budget.overBudgetAmount : budget.remainingAmount}
              currency={budget.currencyCode}
            />
          </dd>
        </div>
      </dl>
      <div className="mt-5 flex gap-2">
        <Button
          onClick={onEdit}
          size="sm"
          variant="secondary"
          aria-label={`Edit ${budget.category.name} budget`}
        >
          <Pencil className="h-4 w-4" />
          Edit
        </Button>
        <Button
          onClick={onDelete}
          size="sm"
          variant="ghost"
          aria-label={`Delete ${budget.category.name} budget`}
        >
          <Trash2 className="h-4 w-4" />
          Delete
        </Button>
      </div>
    </Card>
  );
}
