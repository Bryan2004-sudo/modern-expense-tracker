'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { createSavingsContributionSchema, dateInTimeZone } from '@expense-tracker/contracts';
import type { AccountDto, CurrencyDto, SavingsGoalDto } from '@expense-tracker/contracts';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Notice, LoadingState, EmptyState } from '@/components/ui/status';
import { BudgetMoney } from '@/features/budgets/components/budget-money';
import { CurrencySelect } from '@/features/currencies/components/currency-select';
import { Pagination } from '@/features/shared/pagination';
import type { SavingsAction } from '../api/savings';
import { useEligibleTransfers } from '../hooks/use-savings';
interface Props {
  goal: SavingsGoalDto;
  accounts: AccountDto[];
  currencies: CurrencyDto[];
  timeZone: string;
  busy: boolean;
  onCancel: () => void;
  onSave: (action: SavingsAction) => Promise<void>;
}
export function ContributionForm({
  goal,
  accounts,
  currencies,
  timeZone,
  busy,
  onCancel,
  onSave,
}: Props) {
  const [mode, setMode] = useState<'manual' | 'transfer'>('manual');
  const [accountId, setAccountId] = useState('');
  const [currency, setCurrency] = useState(goal.currencyCode);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(dateInTimeZone(new Date(), timeZone));
  const [notes, setNotes] = useState('');
  const [transferId, setTransferId] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const transfers = useEligibleTransfers(page);
  const selected = transfers.data?.items.find((item) => item.id === transferId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    try {
      if (mode === 'transfer') {
        if (!transferId) {
          setError('Choose a transfer to link.');
          return;
        }
        await onSave({ kind: 'link', id: goal.id, transactionId: transferId });
      } else {
        const parsed = createSavingsContributionSchema.safeParse({
          accountId: accountId || null,
          sourceAmount: amount,
          sourceCurrencyCode: currency,
          contributedOn: date,
          notes: notes || null,
        });
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? 'Check the contribution.');
          return;
        }
        await onSave({ kind: 'contribute', id: goal.id, input: parsed.data });
      }
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The contribution could not be saved.');
    }
  }
  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Contribution method">
        <Button
          aria-pressed={mode === 'manual'}
          variant={mode === 'manual' ? 'primary' : 'secondary'}
          disabled={busy}
          onClick={() => {
            setMode('manual');
            setError('');
          }}
        >
          Progress only
        </Button>
        <Button
          aria-pressed={mode === 'transfer'}
          variant={mode === 'transfer' ? 'primary' : 'secondary'}
          disabled={busy}
          onClick={() => {
            setMode('transfer');
            setError('');
          }}
        >
          Link existing transfer
        </Button>
      </div>
      {mode === 'manual' ? (
        <>
          <p className="rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-900">
            This records savings progress only. No money will move between your accounts. Do not
            also link the same money as a transfer.
          </p>
          <Field htmlFor="contribution-account" label="Reference account (optional)">
            <Select
              id="contribution-account"
              value={accountId}
              disabled={busy}
              onChange={(event) => {
                const id = event.target.value;
                setAccountId(id);
                const account = accounts.find((item) => item.id === id);
                if (account) setCurrency(account.currencyCode);
              }}
            >
              <option value="">No account reference</option>
              {accounts
                .filter((item) => !item.isArchived)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.currencyCode}
                  </option>
                ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field htmlFor="contribution-currency" label="Source currency">
              <CurrencySelect
                id="contribution-currency"
                currencies={currencies}
                fallbackCode={currency}
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
                disabled={busy || Boolean(accountId)}
              />
            </Field>
            <Field htmlFor="contribution-amount" label={`Amount (${currency})`}>
              <Input
                id="contribution-amount"
                inputMode="decimal"
                maxLength={20}
                value={amount}
                disabled={busy}
                onChange={(event) => setAmount(event.target.value)}
              />
            </Field>
          </div>
          <Field htmlFor="contribution-date" label="Contribution date">
            <Input
              id="contribution-date"
              type="date"
              value={date}
              disabled={busy}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
          <Field htmlFor="contribution-notes" label="Notes (optional)">
            <Textarea
              id="contribution-notes"
              maxLength={500}
              value={notes}
              disabled={busy}
              onChange={(event) => setNotes(event.target.value)}
            />
          </Field>
          {currency !== goal.currencyCode ? (
            <p className="text-xs leading-5 text-slate-500">
              The backend converts this amount into {goal.currencyCode} using the historical
              official rate available for the selected date, then keeps that snapshot.
            </p>
          ) : null}
        </>
      ) : (
        <>
          <p className="rounded-xl bg-sky-50 p-3 text-sm leading-6 text-sky-900">
            Allocate the full destination amount of one existing transfer to this goal. This does
            not create another transaction. Each transfer can belong to one goal only.
          </p>
          {transfers.isPending ? (
            <LoadingState label="Loading available transfers…" />
          ) : transfers.isError ? (
            <Notice
              tone="error"
              message={transfers.error?.message ?? 'The request could not be completed.'}
            />
          ) : transfers.data?.items.length === 0 ? (
            <EmptyState
              title="No unallocated transfers"
              description="Create a transfer between your accounts first, then return here to allocate it."
              action={
                <Link href="/transactions" className="font-semibold text-brand-700 underline">
                  Open transactions
                </Link>
              }
            />
          ) : (
            <Field htmlFor="savings-transfer" label="Transfer to allocate">
              <Select
                id="savings-transfer"
                disabled={busy}
                value={transferId}
                onChange={(event) => setTransferId(event.target.value)}
              >
                <option value="">Choose a transfer</option>
                {transfers.data?.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.occurredOn} · {item.accountName} → {item.destinationAccountName} ·{' '}
                    {item.destinationCurrencyCode} {item.destinationAmount}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {selected ? (
            <p className="text-sm text-slate-600">
              Destination received:{' '}
              <BudgetMoney
                value={selected.destinationAmount}
                currency={selected.destinationCurrencyCode}
              />
              . Goal progress will be recorded in {goal.currencyCode}.
            </p>
          ) : null}
          {transfers.data ? (
            <Pagination
              meta={transfers.data.meta}
              onPage={(next) => {
                setPage(next);
                setTransferId('');
              }}
            />
          ) : null}
        </>
      )}
      {error ? (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || (mode === 'transfer' && !transferId)}>
          {busy ? 'Saving…' : mode === 'transfer' ? 'Link transfer' : 'Add progress'}
        </Button>
      </div>
    </form>
  );
}
