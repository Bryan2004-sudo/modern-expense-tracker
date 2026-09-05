import { cn } from '@/lib/utils/cn';
import { formatBudgetMoney } from '../utils/budget-display';

export function BudgetMoney({
  value,
  currency,
  className,
}: {
  value: string;
  currency: string;
  className?: string;
}) {
  const negative = value.startsWith('-') && /[1-9]/.test(value);
  return (
    <span className={cn('tabular-nums', className, negative && 'text-rose-600')}>
      {formatBudgetMoney(value, currency)}
    </span>
  );
}
