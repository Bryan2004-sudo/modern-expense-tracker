'use client';

import type {
  AccountDto,
  AccountType,
  CreateAccountInput,
  CurrencyDto,
  UpdateAccountInput,
} from '@expense-tracker/contracts';
import { LoaderCircle, LockKeyhole } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Notice } from '@/components/ui/status';
import { CurrencySelect } from '@/features/currencies/components/currency-select';
import { accountTypeLabel } from '@/lib/utils/format';

interface AccountFormProps {
  account?: AccountDto;
  baseCurrencyCode: string;
  currencies: CurrencyDto[];
  currenciesLoading?: boolean;
  currenciesError?: string;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (input: CreateAccountInput | UpdateAccountInput) => Promise<void>;
}

const types: AccountType[] = ['CASH', 'BANK', 'E_WALLET', 'CREDIT_CARD'];

export function AccountForm({
  account,
  baseCurrencyCode,
  currencies,
  currenciesLoading = false,
  currenciesError,
  submitting,
  onCancel,
  onSubmit,
}: AccountFormProps) {
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'CASH');
  const [currencyCode, setCurrencyCode] = useState(account?.currencyCode ?? baseCurrencyCode);
  const initialBalance = account
    ? account.type === 'CREDIT_CARD'
      ? Math.abs(Number(account.openingBalance)).toFixed(2)
      : Number(account.openingBalance).toFixed(2)
    : '0.00';
  const [openingBalance, setOpeningBalance] = useState(initialBalance);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!account && !currencyCode && baseCurrencyCode) setCurrencyCode(baseCurrencyCode);
  }, [account, baseCurrencyCode, currencyCode]);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Account name is required.');
      return;
    }
    if (!/^-?\d+(?:\.\d{1,4})?$/.test(openingBalance)) {
      setError('Enter a valid opening balance.');
      return;
    }
    if (!account && (!baseCurrencyCode || !/^[A-Z]{3}$/.test(currencyCode))) {
      setError('Wait for your profile and currency catalogue to load, then select a currency.');
      return;
    }

    try {
      if (account) {
        await onSubmit({ name: name.trim(), type, openingBalance });
      } else {
        await onSubmit({
          name: name.trim(),
          type,
          currencyCode,
          openingBalance,
        });
      }
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The account could not be saved.');
    }
  }

  const currencyHint = account
    ? 'Currency is locked after account creation so older transactions keep their correct meaning.'
    : baseCurrencyCode
      ? `Choose the currency actually held by this account. Your dashboard base currency is ${baseCurrencyCode}.`
      : 'Loading your dashboard base currency…';

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field htmlFor="account-name" label="Account name">
        <Input
          autoFocus
          id="account-name"
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          placeholder="Main bank"
          value={name}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field htmlFor="account-type" label="Account type">
          <Select
            id="account-type"
            onChange={(event) => setType(event.target.value as AccountType)}
            value={type}
          >
            {types.map((option) => (
              <option key={option} value={option}>
                {accountTypeLabel(option)}
              </option>
            ))}
          </Select>
        </Field>
        <Field htmlFor="account-currency" label="Account currency" hint={currencyHint}>
          <div className="relative">
            <CurrencySelect
              aria-describedby={account ? 'account-currency-lock' : undefined}
              currencies={currencies}
              disabled={Boolean(account) || currenciesLoading || !baseCurrencyCode}
              fallbackCode={account?.currencyCode ?? baseCurrencyCode}
              id="account-currency"
              onChange={(event) => setCurrencyCode(event.target.value)}
              value={currencyCode}
            />
            {account ? (
              <LockKeyhole
                aria-hidden="true"
                className="pointer-events-none absolute right-9 top-3.5 h-4 w-4 text-slate-400"
              />
            ) : null}
          </div>
          {account ? (
            <span className="sr-only" id="account-currency-lock">
              Locked
            </span>
          ) : null}
        </Field>
      </div>
      {currenciesError ? <Notice message={currenciesError} tone="error" /> : null}
      <Field
        htmlFor="opening-balance"
        label={`${type === 'CREDIT_CARD' ? 'Current outstanding balance' : 'Opening balance'} (${currencyCode || baseCurrencyCode || 'currency'})`}
        hint={
          type === 'CREDIT_CARD'
            ? 'Enter the amount currently owed as a positive number. Ledgerly stores it internally as debt.'
            : 'This is your balance before the first transaction in Ledgerly.'
        }
      >
        <Input
          id="opening-balance"
          inputMode="decimal"
          onChange={(event) => setOpeningBalance(event.target.value)}
          value={openingBalance}
        />
      </Field>
      {error ? <Notice message={error} tone="error" /> : null}
      <div className="flex justify-end gap-2 pt-2">
        <Button onClick={onCancel} variant="secondary">
          Cancel
        </Button>
        <Button
          disabled={
            submitting ||
            (!account &&
              (currenciesLoading || !baseCurrencyCode || !currencyCode || currencies.length === 0))
          }
          type="submit"
        >
          {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
          {account ? 'Save changes' : 'Create account'}
        </Button>
      </div>
    </form>
  );
}
