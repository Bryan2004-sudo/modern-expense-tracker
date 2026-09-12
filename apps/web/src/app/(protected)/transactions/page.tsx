'use client';
import type {
  CreateTransactionInput,
  TransactionDto,
  TransactionType,
  UpdateTransactionInput,
} from '@expense-tracker/contracts';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { EmptyState, LoadingState, Notice } from '@/components/ui/status';
import { useAccounts } from '@/features/accounts/hooks/use-accounts';
import { useProfile } from '@/features/auth/hooks/use-profile';
import { useCategories } from '@/features/categories/hooks/use-categories';
import type { TransactionFilters } from '@/features/transactions/api/transactions';
import { TransactionAmount } from '@/features/transactions/components/transaction-amount';
import { TransactionForm } from '@/features/transactions/components/transaction-form';
import {
  useCreateTransaction,
  useDeleteTransaction,
  useTransactions,
  useUpdateTransaction,
} from '@/features/transactions/hooks/use-transactions';
import { formatDate } from '@/lib/utils/format';
interface FilterFormState {
  search: string;
  from: string;
  to: string;
  type: '' | TransactionType;
  categoryId: string;
  accountId: string;
  minAmount: string;
  maxAmount: string;
}
const emptyFilters: FilterFormState = {
  search: '',
  from: '',
  to: '',
  type: '',
  categoryId: '',
  accountId: '',
  minAmount: '',
  maxAmount: '',
};
export default function TransactionsPage() {
  const [filters, setFilters] = useState<FilterFormState>(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState<TransactionFilters>({});
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<TransactionDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const query = useTransactions({
    ...appliedFilters,
    page,
    pageSize: 10,
    sortBy: 'occurredOn',
    sortDirection: 'desc',
  });
  const accounts = useAccounts(true);
  const categories = useCategories(true);
  const profile = useProfile();
  const createMutation = useCreateTransaction();
  const updateMutation = useUpdateTransaction();
  const deleteMutation = useDeleteTransaction();
  const baseCurrencyCode = profile.data?.baseCurrency ?? accounts.data?.[0]?.baseCurrencyCode ?? '';
  const baseCurrencyLabel = baseCurrencyCode || 'base currency';
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('new') === 'true') {
      setEditing(null);
      setFormOpen(true);
    }
  }, []);
  function updateFilter<Key extends keyof FilterFormState>(
    key: Key,
    value: FilterFormState[Key],
  ): void {
    setFilters((current) => ({ ...current, [key]: value }));
  }
  function applyFilters(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setAppliedFilters({
      search: filters.search || undefined,
      from: filters.from || undefined,
      to: filters.to || undefined,
      type: filters.type || undefined,
      categoryId: filters.categoryId || undefined,
      accountId: filters.accountId || undefined,
      minAmount: filters.minAmount || undefined,
      maxAmount: filters.maxAmount || undefined,
    });
    setPage(1);
  }
  function resetFilters(): void {
    setFilters(emptyFilters);
    setAppliedFilters({});
    setPage(1);
  }
  function openCreate(): void {
    setEditing(null);
    setFormOpen(true);
    setNotice('');
  }
  function openEdit(transaction: TransactionDto): void {
    setEditing(transaction);
    setFormOpen(true);
    setNotice('');
  }
  async function save(input: CreateTransactionInput | UpdateTransactionInput): Promise<void> {
    if (editing) await updateMutation.mutateAsync({ id: editing.id, input });
    else await createMutation.mutateAsync(input as CreateTransactionInput);
    setFormOpen(false);
    setNotice(editing ? 'Transaction updated.' : 'Transaction added.');
  }
  async function remove(transaction: TransactionDto): Promise<void> {
    if (
      !window.confirm(
        transaction.linkedSavingsGoalId
          ? 'Delete this transaction permanently? Account balances will change and its linked savings contribution will also be removed.'
          : 'Delete this transaction permanently? This will immediately change account balances.',
      )
    ) {
      return;
    }
    await deleteMutation.mutateAsync(transaction.id);
    setNotice('Transaction deleted.');
  }
  const hasAccounts = (accounts.data?.filter((account) => !account.isArchived).length ?? 0) > 0;
  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-brand-700">
            Financial activity
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">Transactions</h1>
          <p className="mt-2 text-sm text-slate-500">
            Record each amount in its account currency. Reports use {baseCurrencyLabel} snapshots.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700"
            href="/receipts"
          >
            Scan receipt
          </Link>
          <Button disabled={!hasAccounts} onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add transaction
          </Button>
        </div>
      </header>

      {!hasAccounts && !accounts.isLoading ? (
        <Notice message="Create an active account before adding a transaction." tone="error" />
      ) : null}
      {notice ? <Notice message={notice} /> : null}

      <Card>
        <form className="grid gap-3 md:grid-cols-2 xl:grid-cols-4" onSubmit={applyFilters}>
          <Field htmlFor="filter-search" label="Search notes">
            <Input
              id="filter-search"
              onChange={(event) => updateFilter('search', event.target.value)}
              placeholder="Merchant or note"
              value={filters.search}
            />
          </Field>
          <Field htmlFor="filter-type" label="Type">
            <Select
              id="filter-type"
              onChange={(event) =>
                updateFilter('type', event.target.value as FilterFormState['type'])
              }
              value={filters.type}
            >
              <option value="">All types</option>
              <option value="EXPENSE">Expense</option>
              <option value="INCOME">Income</option>
              <option value="TRANSFER">Transfer</option>
            </Select>
          </Field>
          <Field htmlFor="filter-account" label="Account">
            <Select
              id="filter-account"
              onChange={(event) => updateFilter('accountId', event.target.value)}
              value={filters.accountId}
            >
              <option value="">All accounts</option>
              {accounts.data?.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.currencyCode}
                </option>
              ))}
            </Select>
          </Field>
          <Field htmlFor="filter-category" label="Category">
            <Select
              id="filter-category"
              onChange={(event) => updateFilter('categoryId', event.target.value)}
              value={filters.categoryId}
            >
              <option value="">All categories</option>
              {categories.data?.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field htmlFor="filter-from" label="From">
            <Input
              id="filter-from"
              onChange={(event) => updateFilter('from', event.target.value)}
              type="date"
              value={filters.from}
            />
          </Field>
          <Field htmlFor="filter-to" label="To">
            <Input
              id="filter-to"
              onChange={(event) => updateFilter('to', event.target.value)}
              type="date"
              value={filters.to}
            />
          </Field>
          <Field
            htmlFor="filter-min"
            label={`Minimum amount (${baseCurrencyLabel})`}
            hint="Amount filters use the stored base-currency value."
          >
            <Input
              id="filter-min"
              inputMode="decimal"
              onChange={(event) => updateFilter('minAmount', event.target.value)}
              placeholder="0.00"
              value={filters.minAmount}
            />
          </Field>
          <Field
            htmlFor="filter-max"
            label={`Maximum amount (${baseCurrencyLabel})`}
            hint="Amount filters use the stored base-currency value."
          >
            <Input
              id="filter-max"
              inputMode="decimal"
              onChange={(event) => updateFilter('maxAmount', event.target.value)}
              placeholder="0.00"
              value={filters.maxAmount}
            />
          </Field>
          <div className="flex gap-2 md:col-span-2 xl:col-span-4">
            <Button type="submit">
              <Search className="h-4 w-4" /> Apply filters
            </Button>
            <Button onClick={resetFilters} variant="secondary">
              Reset
            </Button>
          </div>
        </form>
      </Card>

      {query.isError ? (
        <Notice
          message={
            query.error instanceof Error ? query.error.message : 'Transactions could not be loaded.'
          }
          tone="error"
        />
      ) : null}
      {query.isLoading ? <LoadingState label="Loading transactions..." /> : null}
      {query.data?.items.length === 0 ? (
        <EmptyState
          title="No transactions found"
          description={
            Object.keys(appliedFilters).length > 0
              ? 'Try changing the selected filters.'
              : 'Add your first income or expense record.'
          }
          action={
            hasAccounts ? (
              <Button onClick={openCreate}>
                <ArrowLeftRight className="h-4 w-4" /> Add transaction
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {query.data && query.data.items.length > 0 ? (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4">Date</th>
                  <th className="px-5 py-4">Type</th>
                  <th className="px-5 py-4">Details</th>
                  <th className="px-5 py-4">Account</th>
                  <th className="px-5 py-4 text-right">Amount</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {query.data.items.map((transaction) => {
                  const tone =
                    transaction.type === 'INCOME'
                      ? 'income'
                      : transaction.type === 'EXPENSE'
                        ? 'expense'
                        : 'transfer';
                  return (
                    <tr className="hover:bg-slate-50/70" key={transaction.id}>
                      <td className="whitespace-nowrap px-5 py-4 font-medium text-slate-600">
                        {formatDate(transaction.occurredOn)}
                      </td>
                      <td className="px-5 py-4">
                        <Badge tone={tone}>{transaction.type}</Badge>
                      </td>
                      <td className="max-w-xs px-5 py-4">
                        <p className="font-bold text-slate-850">
                          {transaction.category?.name ?? 'Account transfer'}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {transaction.notes || 'No notes'}
                        </p>
                        {transaction.exchangeRateProvider !== 'IDENTITY' ? (
                          <p className="mt-1 text-xs text-slate-400">
                            Rate snapshot: {formatDate(transaction.exchangeRateEffectiveOn)}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        <span className="font-semibold text-slate-700">
                          {transaction.account.name}
                        </span>{' '}
                        <span className="text-xs">({transaction.currencyCode})</span>
                        {transaction.destinationAccount ? (
                          <>
                            <span className="mx-1">→</span>
                            <span className="font-semibold text-slate-700">
                              {transaction.destinationAccount.name}
                            </span>{' '}
                            <span className="text-xs">({transaction.destinationCurrencyCode})</span>
                          </>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <TransactionAmount transaction={transaction} />
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-1">
                          <Button
                            aria-label="Edit transaction"
                            onClick={() => openEdit(transaction)}
                            size="sm"
                            variant="ghost"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            aria-label="Delete transaction"
                            onClick={() => void remove(transaction)}
                            size="sm"
                            variant="ghost"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <footer className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row">
            <p className="text-sm text-slate-500">
              Page {query.data.meta.page} of {Math.max(query.data.meta.totalPages, 1)} ·{' '}
              {query.data.meta.totalItems} records
            </p>
            <div className="flex gap-2">
              <Button
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                size="sm"
                variant="secondary"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </Button>
              <Button
                disabled={page >= query.data.meta.totalPages}
                onClick={() => setPage((current) => current + 1)}
                size="sm"
                variant="secondary"
              >
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </footer>
        </Card>
      ) : null}

      <Modal
        description="Ledgerly stores the original amount and a historical base-currency snapshot. Transfers are excluded from income and expense totals."
        onClose={() => setFormOpen(false)}
        open={formOpen}
        title={editing ? 'Edit transaction' : 'Add transaction'}
      >
        <TransactionForm
          accounts={accounts.data ?? []}
          baseCurrencyCode={baseCurrencyCode}
          categories={categories.data ?? []}
          key={editing?.id ?? 'new'}
          onCancel={() => setFormOpen(false)}
          onSubmit={save}
          submitting={createMutation.isPending || updateMutation.isPending}
          transaction={editing ?? undefined}
        />
      </Modal>
    </div>
  );
}
