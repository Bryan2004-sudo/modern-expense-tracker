import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils/cn';
import { formatMoney } from '@/lib/utils/format';

export type MoneySign = 'auto' | 'positive' | 'negative' | 'none';

interface MoneyAmountProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  value: string | number;
  currency: string;
  sign?: MoneySign;
}

export function MoneyAmount({
  value,
  currency,
  sign = 'auto',
  className,
  ...props
}: MoneyAmountProps) {
  const parsedValue = typeof value === 'number' ? value : Number(value);
  const safeValue = Number.isFinite(parsedValue) ? parsedValue : 0;
  const absoluteValue = Math.abs(safeValue);

  const displayValue =
    sign === 'negative'
      ? absoluteValue === 0
        ? 0
        : -absoluteValue
      : sign === 'positive' || sign === 'none'
        ? absoluteValue
        : safeValue;

  const isNegative = displayValue < 0;
  const prefix = sign === 'positive' ? '+' : '';

  return (
    <span
      className={cn(className, isNegative && 'text-rose-600')}
      data-negative={isNegative ? 'true' : undefined}
      {...props}
    >
      {prefix}
      {formatMoney(displayValue, currency)}
    </span>
  );
}
