import type { CurrencyDto } from '@expense-tracker/contracts';
import type { SelectHTMLAttributes } from 'react';
import { Select } from '@/components/ui/select';

interface CurrencySelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  currencies: CurrencyDto[];
  fallbackCode?: string;
}

export function CurrencySelect({ currencies, fallbackCode, ...props }: CurrencySelectProps) {
  const options = [...currencies];
  if (fallbackCode && !options.some((currency) => currency.code === fallbackCode)) {
    options.push({ code: fallbackCode, name: fallbackCode, symbol: null });
  }
  options.sort((left, right) => left.code.localeCompare(right.code));

  return (
    <Select {...props}>
      {options.map((currency) => (
        <option key={currency.code} value={currency.code}>
          {currency.code} — {currency.name}
        </option>
      ))}
    </Select>
  );
}
