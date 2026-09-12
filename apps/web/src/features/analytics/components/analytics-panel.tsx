'use client';
import dynamic from 'next/dynamic';
import { analyticsPeriodQuerySchema } from '@expense-tracker/contracts';
import { ExportControls } from '@/features/exports/components/export-controls';
import { InsightsPanel } from '@/features/insights/components/insights-panel';
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { dateInTimeZone, reportingRange, shiftReportingPeriod } from '@expense-tracker/contracts';
import type { ReportingPeriod } from '@expense-tracker/contracts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { LoadingState, Notice, EmptyState } from '@/components/ui/status';
import { useProfile } from '@/features/auth/hooks/use-profile';
import { BudgetMoney } from '@/features/budgets/components/budget-money';
import { useAnalytics } from '../hooks/use-analytics';
const Charts = dynamic(
  () => import('./analytics-charts').then((module) => module.AnalyticsCharts),
  { ssr: false, loading: () => <LoadingState label="Preparing charts…" /> },
);
const periods: {
  value: ReportingPeriod;
  label: string;
}[] = [
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'ANNUAL', label: 'Annual' },
];
export function AnalyticsPanel() {
  const profile = useProfile();
  const zone = profile.data?.timeZone ?? 'UTC';
  const [period, setPeriod] = useState<ReportingPeriod>('MONTHLY');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const apply = (value: unknown) => {
      const parsed = analyticsPeriodQuerySchema.safeParse(value);
      if (parsed.success) {
        setPeriod(parsed.data.period);
        setSelectedDate(parsed.data.date ?? null);
      }
    };
    if (params.has('period'))
      apply({ period: params.get('period'), date: params.get('date') ?? undefined });
    const select = (event: Event) => {
      if (event instanceof CustomEvent) apply(event.detail);
    };
    window.addEventListener('ledgerly-report-selection', select);
    return () => window.removeEventListener('ledgerly-report-selection', select);
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const today = dateInTimeZone(clock, zone);
  const anchor = selectedDate ?? today;
  const range = reportingRange(period, anchor);
  const query = useAnalytics(period, range.from);
  const data = query.data;
  function shift(direction: -1 | 1) {
    const next = shiftReportingPeriod(period, anchor, direction);
    if (next >= '1900-01-01' && next <= '9998-12-31') setSelectedDate(next);
  }
  return (
    <section aria-labelledby="analytics-title" className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 id="analytics-title" className="text-xl font-black text-slate-950">
            Financial overview
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            A closer look at your selected period—separate from all-time dashboard balances.
          </p>
        </div>
        <div
          className="inline-flex self-start rounded-xl border border-slate-200 bg-white p-1"
          role="group"
          aria-label="Chart reporting period"
        >
          {periods.map((item) => (
            <Button
              size="sm"
              key={item.value}
              variant={period === item.value ? 'primary' : 'ghost'}
              aria-pressed={period === item.value}
              onClick={() => setPeriod(item.value)}
            >
              {item.label}
            </Button>
          ))}
        </div>
      </div>
      <Card className="flex flex-wrap items-end justify-between gap-4 !p-4">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-semibold text-slate-600" htmlFor="analytics-date">
            {period === 'ANNUAL'
              ? 'Reporting year'
              : period === 'MONTHLY'
                ? 'Reporting month'
                : 'A date in the reporting week'}
            {period === 'ANNUAL' ? (
              <Input
                id="analytics-date"
                className="mt-1 w-32"
                type="number"
                min={1900}
                max={9998}
                value={Number(anchor.slice(0, 4))}
                onChange={(event) => {
                  const year = Number(event.target.value);
                  if (Number.isInteger(year) && year >= 1900 && year <= 9998)
                    setSelectedDate(`${year}-01-01`);
                }}
              />
            ) : (
              <Input
                id="analytics-date"
                className="mt-1 w-44"
                type={period === 'MONTHLY' ? 'month' : 'date'}
                min={period === 'MONTHLY' ? '1900-01' : '1900-01-01'}
                max={period === 'MONTHLY' ? '9998-12' : '9998-12-31'}
                value={period === 'MONTHLY' ? anchor.slice(0, 7) : anchor}
                onChange={(event) => {
                  const value = event.target.value;
                  const candidate = period === 'MONTHLY' ? `${value}-01` : value;
                  if (
                    /^\d{4}-\d{2}-\d{2}$/.test(candidate) &&
                    candidate >= '1900-01-01' &&
                    candidate <= '9998-12-31'
                  ) {
                    try {
                      reportingRange(period, candidate);
                      setSelectedDate(candidate);
                    } catch {
                      /* Keep the last valid date while the input is incomplete. */
                    }
                  }
                }}
              />
            )}
          </label>
          <Button
            size="sm"
            variant="secondary"
            aria-label="Previous reporting period"
            disabled={range.from <= '1900-01-07'}
            onClick={() => shift(-1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="secondary"
            aria-label="Next reporting period"
            disabled={range.to >= '9998-12-24'}
            onClick={() => shift(1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setClock(new Date());
              setSelectedDate(null);
            }}
          >
            Current period
          </Button>
        </div>
        <p className="text-xs leading-5 text-slate-500">
          {range.from} to {range.to}
          <br />
          {zone} ·{' '}
          {period === 'WEEKLY'
            ? 'Monday–Sunday'
            : period === 'ANNUAL'
              ? 'January–December'
              : 'Calendar month'}
        </p>
      </Card>
      <ExportControls period={period} date={anchor} from={range.from} to={range.to} />
      {query.isPending ? (
        <LoadingState label="Loading the selected reporting period…" />
      ) : query.isError ? (
        <div className="space-y-3">
          <Notice
            tone="error"
            message={query.error?.message ?? 'The request could not be completed.'}
          />
          <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
            Retry chart request
          </Button>
        </div>
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: 'Period income', value: data.totalIncome, tone: 'text-emerald-700' },
              { label: 'Period expenses', value: data.totalExpense, tone: 'text-red-600' },
              { label: 'Period net cash flow', value: data.netCashFlow, tone: 'text-slate-950' },
            ].map((item) => (
              <Card className="!p-4" key={item.label}>
                <p className="text-xs font-semibold text-slate-500">{item.label}</p>
                <BudgetMoney
                  value={item.value}
                  currency={data.currencyCode}
                  className={`mt-2 block text-xl font-black ${item.tone}`}
                />
              </Card>
            ))}
          </div>
          {data.transactionCount === 0 ? (
            <Card>
              <EmptyState
                title="No transactions for this period"
                description="Select another week, month, or year. Transfers and opening balances do not count as income or expenses."
              />
            </Card>
          ) : (
            <Charts data={data} />
          )}
          <InsightsPanel period={period} date={anchor} />
          <p className="text-xs leading-5 text-slate-500">
            Uses saved historical {data.currencyCode} amounts, including transactions in archived
            accounts. Transfers and opening balances are excluded. Days without activity are
            zero-filled. {query.isFetching ? 'Updating…' : ''}
          </p>
        </>
      ) : null}
    </section>
  );
}
