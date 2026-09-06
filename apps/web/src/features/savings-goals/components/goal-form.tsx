'use client';
import { useState, type FormEvent } from 'react';
import { createSavingsGoalSchema } from '@expense-tracker/contracts';
import type {
  SavingsGoalDto,
  CurrencyDto,
  CreateSavingsGoalInput,
} from '@expense-tracker/contracts';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { CurrencySelect } from '@/features/currencies/components/currency-select';
interface Props {
  goal?: SavingsGoalDto;
  baseCurrency: string;
  currencies: CurrencyDto[];
  busy: boolean;
  onCancel: () => void;
  onSave: (input: CreateSavingsGoalInput) => Promise<void>;
}
export function GoalForm({ goal, baseCurrency, currencies, busy, onCancel, onSave }: Props) {
  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState(goal?.targetAmount ?? '');
  const [currency, setCurrency] = useState(goal?.currencyCode ?? baseCurrency);
  const [date, setDate] = useState(goal?.targetDate ?? '');
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    const parsed = createSavingsGoalSchema.safeParse({
      name,
      targetAmount: target,
      currencyCode: currency,
      targetDate: date || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the goal details.');
      return;
    }
    try {
      await onSave(parsed.data);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The goal could not be saved.');
    }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Goal name" htmlFor="goal-name">
        <Input
          id="goal-name"
          value={name}
          maxLength={100}
          onChange={(event) => setName(event.target.value)}
          disabled={busy}
          placeholder="Emergency fund"
          autoFocus
        />
      </Field>
      <Field
        label="Currency"
        htmlFor="goal-currency"
        hint={
          goal
            ? 'A goal currency stays fixed so old contributions keep their meaning.'
            : 'Contributions are converted into this currency.'
        }
      >
        <CurrencySelect
          id="goal-currency"
          value={currency}
          fallbackCode={currency}
          currencies={currencies}
          disabled={busy || Boolean(goal)}
          onChange={(event) => setCurrency(event.target.value)}
        />
      </Field>
      <Field label={`Target amount (${currency})`} htmlFor="goal-target">
        <Input
          id="goal-target"
          inputMode="decimal"
          value={target}
          maxLength={20}
          onChange={(event) => setTarget(event.target.value)}
          disabled={busy}
          placeholder="50000.00"
        />
      </Field>
      <Field label="Target date (optional)" htmlFor="goal-date">
        <Input
          id="goal-date"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          disabled={busy}
        />
      </Field>
      <p className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
        A goal tracks money you earmark. Creating a target does not move money or change your
        account balances.
      </p>
      {error ? (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button disabled={busy} type="submit">
          {busy ? 'Saving…' : goal ? 'Save goal' : 'Create goal'}
        </Button>
      </div>
    </form>
  );
}
