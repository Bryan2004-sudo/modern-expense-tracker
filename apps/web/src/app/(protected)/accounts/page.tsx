'use client';

import type {
  AccountDto,
  CreateAccountInput,
  UpdateAccountInput,
} from '@expense-tracker/contracts';
import { ArchiveRestore, Pencil, Plus, Trash2, WalletCards } from 'lucide-react';
import { useState } from 'react';
import { AccountForm } from '@/features/accounts/components/account-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { MoneyAmount } from '@/components/ui/money-amount';
import { EmptyState, LoadingState, Notice } from '@/components/ui/status';
import {
  useAccounts,
  useCreateAccount,
  useDeleteAccount,
  useUpdateAccount,
} from '@/features/accounts/hooks/use-accounts';
import { accountTypeLabel } from '@/lib/utils/format';
import { useDashboard } from '@/features/dashboard/hooks/use-dashboard';

export default function AccountsPage() {
  const [includeArchived, setIncludeArchived] = useState(false);
  const [editing, setEditing] = useState<AccountDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const accounts = useAccounts(includeArchived);
  const dashboard = useDashboard();
  const createMutation = useCreateAccount();
  const updateMutation = useUpdateAccount();
  const deleteMutation = useDeleteAccount();
  const currency = dashboard.data?.currency ?? 'PHP';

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
    )
      return;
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
            Manage cash, bank, e-wallet, and credit-card balances.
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
      {accounts.isLoading ? <LoadingState label="Loading accounts..." /> : null}
      {accounts.data?.length === 0 ? (
        <EmptyState
          title="Create your first account"
          description="An account represents where money is stored or owed."
          action={
            <Button onClick={openCreate}>
              <WalletCards className="h-4 w-4" /> Create account
            </Button>
          }
        />
      ) : null}
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {accounts.data?.map((account) => (
          <Card className={account.isArchived ? 'opacity-70' : ''} key={account.id}>
            <div className="flex items-start justify-between gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-slate-700">
                <WalletCards className="h-5 w-5" />
              </span>
              {account.isArchived ? (
                <Badge tone="archived">Archived</Badge>
              ) : (
                <Badge>{accountTypeLabel(account.type)}</Badge>
              )}
            </div>
            <p className="mt-5 text-lg font-black text-slate-950">{account.name}</p>
            <p className="mt-1 text-sm text-slate-500">Current balance</p>
            <MoneyAmount
              className="mt-1 block text-2xl font-black tracking-tight text-slate-950"
              currency={currency}
              value={account.balance}
            />
            <p className="mt-2 text-xs text-slate-400">
              Opening: <MoneyAmount currency={currency} value={account.openingBalance} />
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
        ))}
      </section>
      <Modal
        description="Balances are derived from the opening amount and transactions."
        onClose={() => setFormOpen(false)}
        open={formOpen}
        title={editing ? 'Edit account' : 'Create account'}
      >
        <AccountForm
          account={editing ?? undefined}
          key={editing?.id ?? 'new'}
          onCancel={() => setFormOpen(false)}
          onSubmit={save}
          submitting={createMutation.isPending || updateMutation.isPending}
        />
      </Modal>
    </div>
  );
}
