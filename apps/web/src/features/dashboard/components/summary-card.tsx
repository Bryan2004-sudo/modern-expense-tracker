import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { MoneyAmount } from '@/components/ui/money-amount';
import { cn } from '@/lib/utils/cn';

interface SummaryCardProps {
  label: string;
  amount: string | number;
  currency: string;
  supportingText: string;
  icon: LucideIcon;
  tone?: 'neutral' | 'income' | 'expense';
}

export function SummaryCard({
  label,
  amount,
  currency,
  supportingText,
  icon: Icon,
  tone = 'neutral',
}: SummaryCardProps) {
  return (
    <Card className="relative overflow-hidden">
      <div
        className={cn(
          'absolute right-0 top-0 h-24 w-24 -translate-y-8 translate-x-8 rounded-full',
          tone === 'income' && 'bg-emerald-100',
          tone === 'expense' && 'bg-rose-100',
          tone === 'neutral' && 'bg-slate-100',
        )}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-500">{label}</p>
          <MoneyAmount
            className="mt-2 block break-words text-2xl font-black tracking-tight text-slate-950"
            currency={currency}
            value={amount}
          />
          <p className="mt-2 text-xs text-slate-500">{supportingText}</p>
        </div>
        <span
          className={cn(
            'grid h-11 w-11 shrink-0 place-items-center rounded-xl',
            tone === 'income' && 'bg-emerald-50 text-emerald-700',
            tone === 'expense' && 'bg-rose-50 text-rose-700',
            tone === 'neutral' && 'bg-slate-100 text-slate-700',
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
      </div>
    </Card>
  );
}
