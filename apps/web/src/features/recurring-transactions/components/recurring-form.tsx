'use client';
import { createRecurringTransactionSchema, dateInTimeZone } from '@expense-tracker/contracts';
import type {
  AccountDto,
  CategoryDto,
  CreateRecurringTransactionInput,
  RecurrenceFrequency,
  RecurringTransactionDto,
  TransactionType,
} from '@expense-tracker/contracts';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { TimeZoneField } from '@/features/shared/time-zone-field';
interface Props {
  schedule?: RecurringTransactionDto;
  accounts: AccountDto[];
  categories: CategoryDto[];
  defaultTimeZone: string;
  busy: boolean;
  onCancel: () => void;
  onSave: (input: CreateRecurringTransactionInput) => Promise<void>;
}
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export function RecurringForm({
  schedule,
  accounts,
  categories,
  defaultTimeZone,
  busy,
  onCancel,
  onSave,
}: Props) {
  const [type, setType] = useState<TransactionType>(schedule?.type ?? 'EXPENSE');
  const [accountId, setAccountId] = useState(schedule?.accountId ?? '');
  const [destinationId, setDestinationId] = useState(schedule?.destinationAccountId ?? '');
  const [categoryId, setCategoryId] = useState(schedule?.categoryId ?? '');
  const [amount, setAmount] = useState(schedule?.amount ?? '');
  const [notes, setNotes] = useState(schedule?.notes ?? '');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>(schedule?.frequency ?? 'MONTHLY');
  const [interval, setIntervalValue] = useState(String(schedule?.interval ?? 1));
  const [dayOfWeek, setDayOfWeek] = useState(String(schedule?.dayOfWeek ?? 1));
  const [dayOfMonth, setDayOfMonth] = useState(String(schedule?.dayOfMonth ?? 1));
  const [month, setMonth] = useState(String(schedule?.monthOfYear ?? 1));
  const [start, setStart] = useState(
    schedule?.startOn ?? dateInTimeZone(new Date(), defaultTimeZone),
  );
  const [end, setEnd] = useState(schedule?.endOn ?? '');
  const [zone, setZone] = useState(schedule?.timeZone ?? defaultTimeZone);
  const [error, setError] = useState('');
  const source = accounts.find((account) => account.id === accountId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    const parsed = createRecurringTransactionSchema.safeParse({
      type,
      amount,
      accountId,
      destinationAccountId: type === 'TRANSFER' ? destinationId : null,
      categoryId: type === 'TRANSFER' ? null : categoryId,
      notes: notes || null,
      frequency,
      interval: Number(interval),
      dayOfWeek: frequency === 'WEEKLY' ? Number(dayOfWeek) : null,
      dayOfMonth: frequency === 'MONTHLY' || frequency === 'YEARLY' ? Number(dayOfMonth) : null,
      monthOfYear: frequency === 'YEARLY' ? Number(month) : null,
      startOn: start,
      endOn: end || null,
      timeZone: zone,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check your schedule.');
      return;
    }
    try {
      await onSave(parsed.data);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The schedule could not be saved.');
    }
  }
  return (
    <form className="space-y-4" noValidate onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field htmlFor="recurring-type" label="Transaction type">
          <Select
            id="recurring-type"
            value={type}
            disabled={busy}
            onChange={(event) => {
              setType(event.target.value as TransactionType);
              setCategoryId('');
            }}
          >
            <option value="EXPENSE">Expense</option>
            <option value="INCOME">Income</option>
            <option value="TRANSFER">Transfer</option>
          </Select>
        </Field>
        <Field
          htmlFor="recurring-amount"
          label={`Amount${source ? ` (${source.currencyCode})` : ''}`}
        >
          <Input
            id="recurring-amount"
            inputMode="decimal"
            value={amount}
            maxLength={20}
            disabled={busy}
            placeholder="8000.00"
            onChange={(event) => setAmount(event.target.value)}
          />
        </Field>
      </div>
      <Field htmlFor="recurring-account" label={type === 'TRANSFER' ? 'From account' : 'Account'}>
        <Select
          id="recurring-account"
          value={accountId}
          disabled={busy}
          onChange={(event) => setAccountId(event.target.value)}
        >
          <option value="">Choose an account</option>
          {accounts
            .filter((account) => !account.isArchived || account.id === accountId)
            .map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} · {account.currencyCode}
                {account.isArchived ? ' (archived)' : ''}
              </option>
            ))}
        </Select>
      </Field>
      {type === 'TRANSFER' ? (
        <Field htmlFor="recurring-destination" label="To account">
          <Select
            id="recurring-destination"
            value={destinationId}
            disabled={busy}
            onChange={(event) => setDestinationId(event.target.value)}
          >
            <option value="">Choose a destination</option>
            {accounts
              .filter(
                (account) =>
                  account.id !== accountId && (!account.isArchived || account.id === destinationId),
              )
              .map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.currencyCode}
                </option>
              ))}
          </Select>
        </Field>
      ) : (
        <Field htmlFor="recurring-category" label="Category">
          <Select
            id="recurring-category"
            value={categoryId}
            disabled={busy}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">Choose a category</option>
            {categories
              .filter(
                (category) =>
                  category.type === type && (!category.isArchived || category.id === categoryId),
              )
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {category.isArchived ? ' (archived)' : ''}
                </option>
              ))}
          </Select>
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field htmlFor="recurring-frequency" label="Frequency">
          <Select
            id="recurring-frequency"
            disabled={busy}
            value={frequency}
            onChange={(event) => setFrequency(event.target.value as RecurrenceFrequency)}
          >
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
            <option value="YEARLY">Yearly</option>
          </Select>
        </Field>
        <Field htmlFor="recurring-interval" label="Every" hint="For example: every 2 months.">
          <Input
            id="recurring-interval"
            type="number"
            min={1}
            max={365}
            value={interval}
            disabled={busy}
            onChange={(event) => setIntervalValue(event.target.value)}
          />
        </Field>
      </div>
      {frequency === 'WEEKLY' ? (
        <Field htmlFor="recurring-weekday" label="Day of week">
          <Select
            id="recurring-weekday"
            value={dayOfWeek}
            disabled={busy}
            onChange={(event) => setDayOfWeek(event.target.value)}
          >
            {weekdays.map((name, index) => (
              <option value={index + 1} key={name}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {frequency === 'YEARLY' ? (
        <Field htmlFor="recurring-month" label="Month">
          <Select
            id="recurring-month"
            value={month}
            disabled={busy}
            onChange={(event) => setMonth(event.target.value)}
          >
            {Array.from({ length: 12 }, (_, index) => (
              <option key={index} value={index + 1}>
                {new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(
                  new Date(Date.UTC(2026, index, 1)),
                )}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {frequency === 'MONTHLY' || frequency === 'YEARLY' ? (
        <Field
          htmlFor="recurring-month-day"
          label="Day of month"
          hint="Days 29–31 use the last valid day of a shorter month."
        >
          <Input
            id="recurring-month-day"
            type="number"
            min={1}
            max={31}
            value={dayOfMonth}
            disabled={busy}
            onChange={(event) => setDayOfMonth(event.target.value)}
          />
        </Field>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field htmlFor="recurring-start" label="Start date">
          <Input
            id="recurring-start"
            type="date"
            min="1900-01-01"
            max="9998-12-31"
            value={start}
            disabled={busy}
            onChange={(event) => setStart(event.target.value)}
          />
        </Field>
        <Field htmlFor="recurring-end" label="End date (optional)">
          <Input
            id="recurring-end"
            type="date"
            min={start}
            max="9998-12-31"
            value={end}
            disabled={busy}
            onChange={(event) => setEnd(event.target.value)}
          />
        </Field>
      </div>
      <TimeZoneField id="recurring-zone" value={zone} onChange={setZone} disabled={busy} />
      <Field htmlFor="recurring-notes" label="Label / notes">
        <Textarea
          id="recurring-notes"
          maxLength={500}
          value={notes}
          disabled={busy}
          placeholder="Monthly rent"
          onChange={(event) => setNotes(event.target.value)}
        />
      </Field>
      <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">
        Past start dates create overdue transactions in batches. Resuming catches up missed dates.
        Changing the calendar skips old ungenerated dates and starts from today; amount/notes
        changes affect the next ungenerated date. Existing history is never rewritten.
      </p>
      {type === 'TRANSFER' ? (
        <p className="text-xs text-slate-500">
          The source amount is fixed. Each occurrence converts the destination using the available
          official rate for that scheduled date.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel} disabled={busy} variant="secondary">
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : schedule ? 'Save schedule' : 'Create schedule'}
        </Button>
      </div>
    </form>
  );
}
