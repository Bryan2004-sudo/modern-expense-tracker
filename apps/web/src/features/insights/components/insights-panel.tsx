'use client';
import { useQuery } from '@tanstack/react-query';
import type { ReportingPeriod, SpendingInsightsDto } from '@expense-tracker/contracts';
import { useAuth } from '@/contexts/auth-context';
import { Card } from '@/components/ui/card';
import { LoadingState, Notice } from '@/components/ui/status';
import { apiRequest, queryString } from '@/lib/api/http-client';
export function InsightsPanel({ period, date }: { period: ReportingPeriod; date: string }) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ['insights', user?.uid, period, date],
    enabled: Boolean(user),
    staleTime: 15000,
    refetchInterval: 60000,
    queryFn: ({ signal }) =>
      apiRequest<SpendingInsightsDto>(`/insights${queryString({ period, date })}`, { signal }),
  });
  return (
    <Card className="space-y-4">
      <div>
        <h3 className="text-lg font-black">Spending insights</h3>
        <p className="mt-1 text-xs text-slate-500">
          Calculated by Ledgerly’s local rules. No AI provider, forecasts, or investment advice.
        </p>
      </div>
      {query.isPending ? (
        <LoadingState label="Calculating insights…" />
      ) : query.isError ? (
        <Notice tone="error" message={query.error.message} />
      ) : query.data ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            {query.data.insights.map((item) => (
              <article key={item.code} className="rounded-xl bg-slate-50 p-4">
                <h4
                  className={`text-sm font-bold ${item.tone === 'caution' ? 'text-rose-700' : item.tone === 'positive' ? 'text-emerald-700' : 'text-slate-900'}`}
                >
                  {item.title}
                </h4>
                <p className="mt-2 text-sm leading-6 text-slate-600">{item.explanation}</p>
              </article>
            ))}
          </div>
          <p className="text-xs leading-5 text-slate-500">
            {query.data.comparisonNotice} Updated{' '}
            {new Date(query.data.generatedAt).toLocaleString()}.
          </p>
        </>
      ) : null}
    </Card>
  );
}
