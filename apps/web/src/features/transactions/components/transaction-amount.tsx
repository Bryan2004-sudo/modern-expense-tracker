import type { TransactionDto } from '@expense-tracker/contracts';
import { ArrowRight } from 'lucide-react';
import { MoneyAmount, type MoneySign } from '@/components/ui/money-amount';
import { cn } from '@/lib/utils/cn';

interface TransactionAmountProps {
  transaction: TransactionDto;
  className?: string;
  align?: 'left' | 'right';
  showBaseEquivalent?: boolean;
}

function transactionSign(transaction: TransactionDto): MoneySign {
  if (transaction.type === 'INCOME') return 'positive';
  if (transaction.type === 'EXPENSE') return 'negative';
  return 'none';
}

export function TransactionAmount({
  transaction,
  className,
  align = 'right',
  showBaseEquivalent = true,
}: TransactionAmountProps) {
  const differentFromBase = transaction.currencyCode !== transaction.baseCurrencyCode;
  const isCrossCurrencyTransfer =
    transaction.type === 'TRANSFER' &&
    transaction.destinationAmount !== null &&
    transaction.destinationCurrencyCode !== null &&
    transaction.destinationCurrencyCode !== transaction.currencyCode;
  const alignment = align === 'right' ? 'items-end text-right' : 'items-start text-left';

  return (
    <div className={cn('flex flex-col', alignment, className)}>
      {transaction.type === 'TRANSFER' && transaction.destinationAmount ? (
        <div className="flex flex-wrap items-center justify-end gap-1.5 font-black text-slate-900">
          <MoneyAmount currency={transaction.currencyCode} value={transaction.amount} />
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
          <MoneyAmount
            currency={transaction.destinationCurrencyCode ?? transaction.currencyCode}
            value={transaction.destinationAmount}
          />
        </div>
      ) : (
        <MoneyAmount
          className="font-black text-slate-900"
          currency={transaction.currencyCode}
          sign={transactionSign(transaction)}
          value={transaction.amount}
        />
      )}

      {showBaseEquivalent && (differentFromBase || isCrossCurrencyTransfer) ? (
        <span className="mt-1 text-xs text-slate-400">
          Base value:{' '}
          <MoneyAmount
            currency={transaction.baseCurrencyCode}
            sign={transactionSign(transaction)}
            value={transaction.baseAmount}
          />
        </span>
      ) : null}
    </div>
  );
}
