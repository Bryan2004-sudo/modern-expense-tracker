'use client';

import type {
  AccountDto,
  AccountType,
  CreateAccountInput,
  UpdateAccountInput,
} from '@expense-tracker/contracts';
import { LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Notice } from '@/components/ui/status';
import { accountTypeLabel } from '@/lib/utils/format';

interface AccountFormProps {
  account?: AccountDto;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (input: CreateAccountInput | UpdateAccountInput) => Promise<void>;
}

const types: AccountType[] = ['CASH', 'BANK', 'E_WALLET', 'CREDIT_CARD'];

export function AccountForm({ account, submitting, onCancel, onSubmit }: AccountFormProps) {
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'CASH');
  const initialBalance = account
    ? account.type === 'CREDIT_CARD'
      ? Math.abs(Number(account.openingBalance)).toFixed(2)
      : Number(account.openingBalance).toFixed(2)
    : '0.00';
  const [openingBalance, setOpeningBalance] = useState(initialBalance);
  const [error, setError] = useState('');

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
    try {
      await onSubmit({ name: name.trim(), type, openingBalance });
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The account could not be saved.');
    }
  }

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
      <Field
        htmlFor="opening-balance"
        label={type === 'CREDIT_CARD' ? 'Current outstanding balance' : 'Opening balance'}
        hint={
          type === 'CREDIT_CARD'
            ? 'Enter the amount currently owed as a positive number. It is stored internally as debt.'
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
        <Button disabled={submitting} type="submit">
          {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
          {account ? 'Save changes' : 'Create account'}
        </Button>
      </div>
    </form>
  );
}
