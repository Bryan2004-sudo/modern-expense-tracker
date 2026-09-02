import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'income' | 'expense' | 'transfer' | 'archived';
}) {
  const classes = {
    neutral: 'bg-slate-100 text-slate-700',
    income: 'bg-emerald-100 text-emerald-800',
    expense: 'bg-rose-100 text-rose-800',
    transfer: 'bg-sky-100 text-sky-800',
    archived: 'bg-amber-100 text-amber-800',
  };
  return (
    <span
      className={cn('inline-flex rounded-full px-2.5 py-1 text-xs font-semibold', classes[tone])}
    >
      {children}
    </span>
  );
}
