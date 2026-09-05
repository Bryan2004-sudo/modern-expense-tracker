'use client';

import type {
  AccountDto,
  CreateAccountInput,
  UpdateAccountInput,
} from '@expense-tracker/contracts';
import { ArchiveRestore, Pencil, Plus, Trash2, WalletCards } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { MoneyAmount } from '@/components/ui/money-amount';
import { EmptyState, LoadingState, Notice } from '@/components/ui/status';
import { AccountForm } from '@/features/accounts/components/account-form';
import {
  useAccounts,
  useCreateAccount,
  useDeleteAccount,
  useUpdateAccount,
} from '@/features/accounts/hooks/use-accounts';
import { useProfile } from '@/features/auth/hooks/use-profile';
import { ExchangeRateNote } from '@/features/currencies/components/exchange-rate-note';
import { useCurrencies } from '@/features/currencies/hooks/use-currencies';
import { accountTypeLabel } from '@/lib/utils/format';

export default function AccountsPage() {
  const [includeArchived, setIncludeArchived] = useState(false);
  const [editing, setEditing] = useState<AccountDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const accounts = useAccounts(includeArchived);
  const currencies = useCurrencies();
  const profile = useProfile();
  const createMutation = useCreateAccount();
  const updateMutation = useUpdateAccount();
  const deleteMutation = useDeleteAccount();
  const baseCurrencyCode = profile.data?.baseCurrency ?? accounts.data?.[0]?.baseCurrencyCode ?? '';
  const profileError =
    profile.isError && profile.error instanceof Error
      ? profile.error.message
      : profile.isError
        ? 'Your profile could not be loaded.'
        : undefined;

  function openCreate(): void {
    setEditing(null);
    setFormOpen(true);
    setNotice('');
  }

  function openEdit(account: AccountDto): void {
    setEditing(account);
    setFormOpen(true);
    setNotice('');
  }

  async function save(input: CreateAccountInput | UpdateAccountInput): Promise<void> {
    if (editing) await updateMutation.mutateAsync({ id: editing.id, input });
    else await createMutation.mutateAsync(input as CreateAccountInput);
    setFormOpen(false);
    setNotice(editing ? 'Account updated.' : 'Account created.');
  }

  async function remove(account: AccountDto): Promise<void> {
    if (
      !window.confirm(
        `Remove ${account.name}? Accounts with transaction history will be archived instead of deleted.`,
      )
    ) {
      return;
    }

    const result = await deleteMutation.mutateAsync(account.id);
    setNotice(
      result.disposition === 'archived'
        ? 'The account was archived to protect transaction history.'
        : 'The unused account was deleted.',
    );
  }

  async function restore(account: AccountDto): Promise<void> {
    await updateMutation.mutateAsync({ id: account.id, input: { isArchived: false } });
    setNotice('Account restored.');
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-brand-700">
            Money locations
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">Accounts</h1>
          <p className="mt-2 text-sm text-slate-500">
            Hold money in different currencies while keeping one{' '}
            {baseCurrencyCode || 'base-currency'} dashboard.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> New account
        </Button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
          <input
            checked={includeArchived}
            className="h-4 w-4 accent-brand-600"
            onChange={(event) => setIncludeArchived(event.target.checked)}
            type="checkbox"
          />{' '}
          Show archived
        </label>
        {baseCurrencyCode ? <Badge>Base currency: {baseCurrencyCode}</Badge> : null}
      </div>

      {notice ? <Notice message={notice} /> : null}
      {accounts.isError ? (
        <Notice
          message={
            accounts.error instanceof Error
              ? accounts.error.message
              : 'Accounts could not be loaded.'
          }
          tone="error"
        />
      ) : null}
      {accounts.isLoading ? <LoadingState label="Loading accounts and current rates..." /> : null}
      {accounts.data?.length === 0 ? (
        <EmptyState
          title="Create your first account"
          description="An account represents where money is stored or owed, including its real currency."
          action={
            <Button onClick={openCreate}>
              <WalletCards className="h-4 w-4" /> Create account
            </Button>
          }
        />
      ) : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {accounts.data?.map((account) => {
          const foreignCurrency = account.currencyCode !== account.baseCurrencyCode;

          return (
            <Card className={account.isArchived ? 'opacity-70' : ''} key={account.id}>
              <div className="flex items-start justify-between gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-slate-700">
                  <WalletCards className="h-5 w-5" />
                </span>
                <div className="flex flex-wrap justify-end gap-2">
                  <Badge>{account.currencyCode}</Badge>
                  {account.isArchived ? (
                    <Badge tone="archived">Archived</Badge>
                  ) : (
                    <Badge>{accountTypeLabel(account.type)}</Badge>
                  )}
                </div>
              </div>

              <p className="mt-5 text-lg font-black text-slate-950">{account.name}</p>
              <p className="mt-1 text-sm text-slate-500">Current balance</p>
              <MoneyAmount
                className="mt-1 block text-2xl font-black tracking-tight text-slate-950"
                currency={account.currencyCode}
                value={account.balance}
              />

              {foreignCurrency ? (
                <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Dashboard equivalent
                  </p>
                  <MoneyAmount
                    className="mt-1 block font-bold text-slate-700"
                    currency={account.baseCurrencyCode}
                    value={account.baseBalance}
                  />
                  <ExchangeRateNote
                    className="mt-2"
                    compact
                    effectiveDate={account.exchangeRateEffectiveOn}
                    provider={account.exchangeRateProvider}
                    status={account.exchangeRateStatus}
                  />
                </div>
              ) : null}

              <p className="mt-3 text-xs text-slate-400">
                Opening:{' '}
                <MoneyAmount currency={account.currencyCode} value={account.openingBalance} />
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                {account.isArchived ? (
                  <Button onClick={() => void restore(account)} size="sm" variant="secondary">
                    <ArchiveRestore className="h-4 w-4" /> Restore
                  </Button>
                ) : (
                  <Button onClick={() => openEdit(account)} size="sm" variant="secondary">
                    <Pencil className="h-4 w-4" /> Edit
                  </Button>
                )}
                <Button onClick={() => void remove(account)} size="sm" variant="ghost">
                  <Trash2 className="h-4 w-4" /> Remove
                </Button>
              </div>
            </Card>
          );
        })}
      </section>

      <Modal
        description="Balances use the account currency. Foreign balances are converted only for your base-currency dashboard."
        onClose={() => setFormOpen(false)}
        open={formOpen}
        title={editing ? 'Edit account' : 'Create account'}
      >
        <AccountForm
          account={editing ?? undefined}
          baseCurrencyCode={baseCurrencyCode}
          currencies={currencies.data ?? []}
          currenciesError={
            profileError ??
            (currencies.isError
              ? currencies.error instanceof Error
                ? currencies.error.message
                : 'Currencies could not be loaded.'
              : undefined)
          }
          currenciesLoading={currencies.isLoading || profile.isLoading}
          key={editing?.id ?? 'new'}
          onCancel={() => setFormOpen(false)}
          onSubmit={save}
          submitting={createMutation.isPending || updateMutation.isPending}
        />
      </Modal>
    </div>
  );
}
