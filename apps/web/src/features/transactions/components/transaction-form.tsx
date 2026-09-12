'use client';
import type {
  TransactionDraft,
  AccountDto,
  CategoryDto,
  CreateTransactionInput,
  TransactionDto,
  TransactionType,
  UpdateTransactionInput,
} from '@expense-tracker/contracts';
import { LoaderCircle } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Notice } from '@/components/ui/status';
import { Textarea } from '@/components/ui/textarea';
import { CurrencyConversionPreview } from '@/features/currencies/components/currency-conversion-preview';
import { accountTypeLabel, todayIsoDate } from '@/lib/utils/format';
interface TransactionFormProps {
  accounts: AccountDto[];
  categories: CategoryDto[];
  baseCurrencyCode: string;
  transaction?: TransactionDto;
  draft?: TransactionDraft;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (input: CreateTransactionInput | UpdateTransactionInput) => Promise<void>;
}
export function TransactionForm({
  accounts,
  categories,
  baseCurrencyCode,
  transaction,
  draft,
  submitting,
  onCancel,
  onSubmit,
}: TransactionFormProps) {
  const [type, setType] = useState<TransactionType>(transaction?.type ?? draft?.type ?? 'EXPENSE');
  const [amount, setAmount] = useState(transaction?.amount ?? draft?.amount ?? '');
  const [accountId, setAccountId] = useState(
    transaction?.account.id ??
      (draft ? '' : (accounts.find((account) => !account.isArchived)?.id ?? '')),
  );
  const [destinationAccountId, setDestinationAccountId] = useState(
    transaction?.destinationAccount?.id ?? '',
  );
  const [categoryId, setCategoryId] = useState(transaction?.category?.id ?? '');
  const [occurredOn, setOccurredOn] = useState(
    transaction?.occurredOn ?? (draft ? (draft.occurredOn ?? '') : todayIsoDate()),
  );
  const [notes, setNotes] = useState(transaction?.notes ?? draft?.notes ?? '');
  const [error, setError] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const linkedToSavings = Boolean(transaction?.linkedSavingsGoalId);
  const availableAccounts = useMemo(
    () =>
      accounts.filter(
        (account) =>
          !account.isArchived ||
          account.id === transaction?.account.id ||
          account.id === transaction?.destinationAccount?.id,
      ),
    [accounts, transaction],
  );
  const availableCategories = useMemo(
    () =>
      categories.filter(
        (category) =>
          category.type === type &&
          (!category.isArchived || category.id === transaction?.category?.id),
      ),
    [categories, transaction, type],
  );
  const sourceAccount = availableAccounts.find((account) => account.id === accountId);
  const destinationAccount = availableAccounts.find(
    (account) => account.id === destinationAccountId,
  );
  const previewTargetCurrency =
    type === 'TRANSFER' ? destinationAccount?.currencyCode : baseCurrencyCode;
  function changeType(nextType: TransactionType): void {
    setType(nextType);
    setCategoryId('');
    setDestinationAccountId('');
  }
  function changeSourceAccount(nextAccountId: string): void {
    setAccountId(nextAccountId);
    if (nextAccountId === destinationAccountId) setDestinationAccountId('');
  }
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;
    setError('');
    if (draft && !reviewed) {
      setError('Review the suggested details and confirm the checkbox before saving.');
      return;
    }
    if (draft?.currencyCode && sourceAccount?.currencyCode !== draft.currencyCode) {
      setError(
        `Select an account in ${draft.currencyCode}. The suggested amount has not been converted.`,
      );
      return;
    }
    if (!occurredOn) {
      setError('Select the actual transaction date.');
      return;
    }
    // A linked contribution uses this transfer's original monetary snapshot.
    // Notes remain editable without re-converting or rounding any amount.
    if (linkedToSavings) {
      try {
        await onSubmit({ notes: notes.trim() || null });
      } catch (caught: unknown) {
        setError(caught instanceof Error ? caught.message : 'The notes could not be saved.');
      }
      return;
    }
    if (!/^\d+(?:\.\d{1,4})?$/.test(amount) || Number(amount) <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (!accountId) {
      setError('Select a source account.');
      return;
    }
    if (type === 'TRANSFER' && !destinationAccountId) {
      setError('Select a destination account.');
      return;
    }
    if (type === 'TRANSFER' && destinationAccountId === accountId) {
      setError('Source and destination accounts must be different.');
      return;
    }
    if (type !== 'TRANSFER' && !categoryId) {
      setError('Select a category.');
      return;
    }
    const input: CreateTransactionInput = {
      type,
      amount,
      accountId,
      destinationAccountId: type === 'TRANSFER' ? destinationAccountId : null,
      categoryId: type === 'TRANSFER' ? null : categoryId,
      occurredOn,
      notes: notes.trim() || null,
    };
    try {
      await onSubmit(input);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The transaction could not be saved.');
    }
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      {draft ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <p className="font-bold">
            {draft.source === 'RECEIPT' ? 'Receipt' : 'Assistant'} draft — not saved
          </p>
          <p className="mt-1">
            Suggested currency: {draft.currencyCode ?? 'Unspecified; confirm against your account'}.
            Account and category are never chosen automatically.
          </p>
          {draft.warnings.map((warning, index) => (
            <p className="mt-1" key={index}>
              {warning}
            </p>
          ))}
        </div>
      ) : null}
      {availableAccounts.length === 0 ? (
        <Notice message="Create an active account before adding a transaction." tone="error" />
      ) : null}

      {linkedToSavings ? (
        <Notice message="This transfer is linked to a savings goal. You can edit its notes. To change its amount, date, or accounts, first remove its contribution from the goal; the transfer itself will remain." />
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field htmlFor="transaction-type" label="Transaction type">
          <Select
            disabled={linkedToSavings}
            id="transaction-type"
            onChange={(event) => changeType(event.target.value as TransactionType)}
            value={type}
          >
            <option value="EXPENSE">Expense</option>
            <option value="INCOME">Income</option>
            <option value="TRANSFER">Transfer</option>
          </Select>
        </Field>
        <Field
          htmlFor="transaction-amount"
          label={`Amount${sourceAccount ? ` (${sourceAccount.currencyCode})` : ''}`}
          hint="Enter the amount in the selected source account's currency."
        >
          <Input
            autoFocus
            disabled={linkedToSavings}
            id="transaction-amount"
            inputMode="decimal"
            onChange={(event) => setAmount(event.target.value)}
            placeholder="0.00"
            value={amount}
          />
        </Field>
      </div>

      <Field htmlFor="source-account" label={type === 'TRANSFER' ? 'Source account' : 'Account'}>
        <Select
          disabled={linkedToSavings}
          id="source-account"
          onChange={(event) => changeSourceAccount(event.target.value)}
          value={accountId}
        >
          <option value="">Select an account</option>
          {availableAccounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name} · {account.currencyCode} · {accountTypeLabel(account.type)}
              {account.isArchived ? ' (archived)' : ''}
            </option>
          ))}
        </Select>
      </Field>

      {type === 'TRANSFER' ? (
        <Field htmlFor="destination-account" label="Destination account">
          <Select
            disabled={linkedToSavings}
            id="destination-account"
            onChange={(event) => setDestinationAccountId(event.target.value)}
            value={destinationAccountId}
          >
            <option value="">Select a destination</option>
            {availableAccounts
              .filter((account) => account.id !== accountId)
              .map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.currencyCode}
                  {account.isArchived ? ' (archived)' : ''}
                </option>
              ))}
          </Select>
        </Field>
      ) : (
        <Field htmlFor="transaction-category" label="Category">
          <Select
            disabled={linkedToSavings}
            id="transaction-category"
            onChange={(event) => setCategoryId(event.target.value)}
            value={categoryId}
          >
            <option value="">Select a category</option>
            {availableCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
                {category.isArchived ? ' (archived)' : ''}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <Field htmlFor="transaction-date" label="Date">
        <Input
          disabled={linkedToSavings}
          id="transaction-date"
          onChange={(event) => setOccurredOn(event.target.value)}
          type="date"
          value={occurredOn}
        />
      </Field>

      {!linkedToSavings ? (
        <CurrencyConversionPreview
          amount={amount}
          effectiveOn={occurredOn}
          sourceCurrencyCode={sourceAccount?.currencyCode}
          targetCurrencyCode={previewTargetCurrency}
        />
      ) : null}

      <Field htmlFor="transaction-notes" label="Notes" hint="Optional, up to 500 characters.">
        <Textarea
          id="transaction-notes"
          maxLength={500}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="What was this transaction for?"
          value={notes}
        />
      </Field>

      {draft ? (
        <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4"
            checked={reviewed}
            onChange={(event) => setReviewed(event.target.checked)}
          />
          I checked the amount, currency, date, account, and category. Save only when I click Add
          transaction.
        </label>
      ) : null}
      {error ? <Notice message={error} tone="error" /> : null}
      <div className="flex justify-end gap-2 pt-2">
        <Button onClick={onCancel} variant="secondary">
          Cancel
        </Button>
        <Button disabled={submitting || availableAccounts.length === 0} type="submit">
          {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
          {transaction ? 'Save changes' : 'Add transaction'}
        </Button>
      </div>
    </form>
  );
}
