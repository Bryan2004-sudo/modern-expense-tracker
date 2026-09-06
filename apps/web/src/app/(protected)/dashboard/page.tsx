'use client';

import { ArrowDownRight, ArrowUpRight, Plus, Scale, WalletCards } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { MoneyAmount } from '@/components/ui/money-amount';
import { EmptyState, LoadingState, Notice } from '@/components/ui/status';
import { ExchangeRateNote } from '@/features/currencies/components/exchange-rate-note';
import { DashboardBudgets } from '@/features/budgets/components/dashboard-budgets';
import { AnalyticsPanel } from '@/features/analytics/components/analytics-panel';
import { SummaryCard } from '@/features/dashboard/components/summary-card';
import { useDashboard } from '@/features/dashboard/hooks/use-dashboard';
import { TransactionAmount } from '@/features/transactions/components/transaction-amount';
import { accountTypeLabel, formatDate } from '@/lib/utils/format';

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
            All-time totals converted to your {data.currency} base currency.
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
          amount={data.totalBalance}
          currency={data.currency}
          icon={WalletCards}
          label="Total balance"
          supportingText="Active accounts converted to base currency"
        />
        <SummaryCard
          amount={data.totalIncome}
          currency={data.currency}
          icon={ArrowUpRight}
          label="Total income"
          supportingText="Historical snapshots; transfers excluded"
          tone="income"
        />
        <SummaryCard
          amount={data.totalExpense}
          currency={data.currency}
          icon={ArrowDownRight}
          label="Total expenses"
          supportingText="Historical snapshots; transfers excluded"
          tone="expense"
        />
        <SummaryCard
          amount={data.netCashFlow}
          currency={data.currency}
          icon={Scale}
          label="Net cash flow"
          supportingText="Income minus expenses"
        />
      </section>

      <DashboardBudgets />

      <AnalyticsPanel />

      <section className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-black text-slate-950">Account balances</h2>
              <p className="mt-1 text-sm text-slate-500">
                Native balances with their current {data.currency} equivalents.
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
              data.accountBalances.map((account) => {
                const foreignCurrency = account.currencyCode !== account.baseCurrencyCode;

                return (
                  <div className="rounded-2xl border border-slate-100 p-4" key={account.id}>
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-bold text-slate-800">{account.name}</p>
                          <Badge>{account.currencyCode}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {accountTypeLabel(account.type)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <MoneyAmount
                          className="font-black text-slate-900"
                          currency={account.currencyCode}
                          value={account.balance}
                        />
                        {foreignCurrency ? (
                          <p className="mt-1 text-xs text-slate-500">
                            ≈{' '}
                            <MoneyAmount
                              currency={account.baseCurrencyCode}
                              value={account.baseBalance}
                            />
                          </p>
                        ) : null}
                      </div>
                    </div>
                    {foreignCurrency ? (
                      <ExchangeRateNote
                        className="mt-3"
                        compact
                        effectiveDate={account.exchangeRateEffectiveOn}
                        provider={account.exchangeRateProvider}
                        status={account.exchangeRateStatus}
                      />
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-black text-slate-950">Recent transactions</h2>
              <p className="mt-1 text-sm text-slate-500">
                Original amounts with historical base-value snapshots.
              </p>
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
                          {transaction.account.name} ({transaction.currencyCode})
                          {transaction.destinationAccount
                            ? ` → ${transaction.destinationAccount.name} (${transaction.destinationCurrencyCode})`
                            : ''}{' '}
                          · {formatDate(transaction.occurredOn)}
                        </p>
                      </div>
                      <TransactionAmount
                        className="shrink-0"
                        showBaseEquivalent
                        transaction={transaction}
                      />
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
