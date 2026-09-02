'use client';

import { ArrowDownRight, ArrowUpRight, Plus, Scale, WalletCards } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, LoadingState, Notice } from '@/components/ui/status';
import { SummaryCard } from '@/features/dashboard/components/summary-card';
import { useDashboard } from '@/features/dashboard/hooks/use-dashboard';
import { accountTypeLabel, formatDate, formatMoney } from '@/lib/utils/format';

export default function DashboardPage() {
  const dashboard = useDashboard();

  if (dashboard.isLoading) return <LoadingState label="Building your dashboard..." />;
  if (dashboard.isError || !dashboard.data) {
    return (
      <Notice
        message={
          dashboard.error instanceof Error
            ? dashboard.error.message
            : 'The dashboard could not be loaded.'
        }
        tone="error"
      />
    );
  }

  const data = dashboard.data;
  return (
    <div className="space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-brand-700">Overview</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-950">
            Financial dashboard
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            All-time totals across your active accounts.
          </p>
        </div>
        <Link href="/transactions?new=true">
          <Button>
            <Plus className="h-4 w-4" /> Add transaction
          </Button>
        </Link>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          icon={WalletCards}
          label="Total balance"
          supportingText="Active accounts combined"
          value={formatMoney(data.totalBalance, data.currency)}
        />
        <SummaryCard
          icon={ArrowUpRight}
          label="Total income"
          supportingText="Transfers are excluded"
          tone="income"
          value={formatMoney(data.totalIncome, data.currency)}
        />
        <SummaryCard
          icon={ArrowDownRight}
          label="Total expenses"
          supportingText="Transfers are excluded"
          tone="expense"
          value={formatMoney(data.totalExpense, data.currency)}
        />
        <SummaryCard
          icon={Scale}
          label="Net cash flow"
          supportingText="Income minus expenses"
          value={formatMoney(data.netCashFlow, data.currency)}
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-black text-slate-950">Account balances</h2>
              <p className="mt-1 text-sm text-slate-500">
                Opening balance plus transaction activity.
              </p>
            </div>
            <Link
              className="text-sm font-bold text-brand-700 hover:text-brand-800"
              href="/accounts"
            >
              Manage
            </Link>
          </div>
          <div className="mt-5 space-y-3">
            {data.accountBalances.length === 0 ? (
              <EmptyState
                title="No accounts yet"
                description="Create a cash, bank, e-wallet, or credit-card account to start tracking."
                action={
                  <Link href="/accounts">
                    <Button size="sm">Create account</Button>
                  </Link>
                }
              />
            ) : (
              data.accountBalances.map((account) => (
                <div
                  className="flex items-center justify-between gap-4 rounded-2xl border border-slate-100 p-4"
                  key={account.id}
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-800">{account.name}</p>
                    <p className="text-xs text-slate-500">{accountTypeLabel(account.type)}</p>
                  </div>
                  <p className="shrink-0 font-black text-slate-900">
                    {formatMoney(account.balance, data.currency)}
                  </p>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-black text-slate-950">Recent transactions</h2>
              <p className="mt-1 text-sm text-slate-500">Your five most recent records.</p>
            </div>
            <Link
              className="text-sm font-bold text-brand-700 hover:text-brand-800"
              href="/transactions"
            >
              View all
            </Link>
          </div>
          <div className="mt-5">
            {data.recentTransactions.length === 0 ? (
              <EmptyState
                title="No transactions yet"
                description="Record income or an expense after creating your first account."
              />
            ) : (
              <div className="space-y-2">
                {data.recentTransactions.map((transaction) => {
                  const tone =
                    transaction.type === 'INCOME'
                      ? 'income'
                      : transaction.type === 'EXPENSE'
                        ? 'expense'
                        : 'transfer';
                  const prefix =
                    transaction.type === 'INCOME' ? '+' : transaction.type === 'EXPENSE' ? '-' : '';
                  return (
                    <div
                      className="flex items-center justify-between gap-4 rounded-2xl px-2 py-3 hover:bg-slate-50"
                      key={transaction.id}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-semibold text-slate-800">
                            {transaction.category?.name ?? 'Account transfer'}
                          </p>
                          <Badge tone={tone}>{transaction.type}</Badge>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500">
                          {transaction.account.name}
                          {transaction.destinationAccount
                            ? ` → ${transaction.destinationAccount.name}`
                            : ''}{' '}
                          · {formatDate(transaction.occurredOn)}
                        </p>
                      </div>
                      <p className="shrink-0 font-black text-slate-900">
                        {prefix}
                        {formatMoney(transaction.amount, data.currency)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      </section>
    </div>
  );
}
