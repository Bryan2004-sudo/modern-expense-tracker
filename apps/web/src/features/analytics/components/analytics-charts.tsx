'use client';
import type { AnalyticsOverviewDto } from '@expense-tracker/contracts';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BudgetMoney } from '@/features/budgets/components/budget-money';
import { Card } from '@/components/ui/card';
const categoryColors = [
  '#0d9488',
  '#4f46e5',
  '#d97706',
  '#db2777',
  '#0284c7',
  '#7c3aed',
  '#65a30d',
  '#ea580c',
  '#475569',
];
export function bucketLabel(key: string, period: AnalyticsOverviewDto['period']): string {
  const day = new Date(`${key.length === 7 ? `${key}-01` : key}T12:00:00Z`);
  return new Intl.DateTimeFormat('en', {
    timeZone: 'UTC',
    ...(period === 'ANNUAL'
      ? { month: 'short' }
      : period === 'WEEKLY'
        ? { weekday: 'short' }
        : { day: 'numeric' }),
  }).format(day);
}
interface TooltipPayload {
  payload?: unknown;
}
function MoneyTooltip({
  active,
  payload,
  currency,
  category = false,
}: {
  active?: boolean;
  payload?: readonly TooltipPayload[];
  currency: string;
  category?: boolean;
}) {
  if (!active || !payload?.[0]?.payload || typeof payload[0].payload !== 'object') return null;
  const row = payload[0].payload as Record<string, unknown>;
  if (category && typeof row.amount === 'string')
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-lg">
        <p className="font-bold">{String(row.categoryName ?? '')}</p>
        <p className="mt-1">
          <BudgetMoney currency={currency} value={row.amount} />
        </p>
        <p className="text-slate-500">{String(row.percentage ?? 0)}% of expenses</p>
      </div>
    );
  if (
    typeof row.income !== 'string' ||
    typeof row.expense !== 'string' ||
    typeof row.netCashFlow !== 'string'
  )
    return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-lg">
      <p className="mb-2 font-bold">{String(row.key ?? '')}</p>
      <p>
        Income: <BudgetMoney currency={currency} value={row.income} className="text-emerald-700" />
      </p>
      <p>
        Expenses: <BudgetMoney currency={currency} value={row.expense} className="text-red-600" />
      </p>
      <p className="mt-1 border-t pt-1">
        Net: <BudgetMoney currency={currency} value={row.netCashFlow} />
      </p>
    </div>
  );
}
export function AnalyticsCharts({ data }: { data: AnalyticsOverviewDto }) {
  // Numbers are used only for drawing geometry. All calculations and displayed money
  // use the API's exact decimal strings, including tooltips and the accessible table.
  const categoryData = data.categories.map((item) => ({
    ...item,
    chartValue: Number(item.amount),
  }));
  const trendData = data.trend.map((item) => ({
    ...item,
    label: bucketLabel(item.key, data.period),
    incomeValue: Number(item.income),
    expenseValue: Number(item.expense),
  }));
  return (
    <div className="grid min-w-0 gap-5 xl:grid-cols-[0.9fr_1.1fr]">
      <Card className="min-w-0">
        <h3 className="font-black text-slate-950">Spending by category</h3>
        <p className="mt-1 text-xs text-slate-500">
          Expense transactions only · {data.currencyCode}
        </p>
        {categoryData.length ? (
          <>
            <div
              className="relative mt-4 h-[280px]"
              role="img"
              aria-label="Donut chart of expenses by category. Exact values are listed below."
            >
              <ResponsiveContainer width="100%" height="100%" minWidth={1}>
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="chartValue"
                    nameKey="categoryName"
                    innerRadius="58%"
                    outerRadius="85%"
                    paddingAngle={2}
                    isAnimationActive={false}
                  >
                    {categoryData.map((item, index) => (
                      <Cell
                        key={item.categoryId}
                        fill={categoryColors[index % categoryColors.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<MoneyTooltip currency={data.currencyCode} category />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <p className="mb-4 text-center text-sm text-slate-500">
              Total expenses{' '}
              <BudgetMoney
                value={data.totalExpense}
                currency={data.currencyCode}
                className="ml-1 font-bold text-slate-950"
              />
            </p>
            <ul className="space-y-3">
              {categoryData.map((item, index) => (
                <li
                  key={item.categoryId}
                  className="flex items-start justify-between gap-3 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: categoryColors[index % categoryColors.length] }}
                    />
                    <span className="break-words text-slate-600">{item.categoryName}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <BudgetMoney
                      currency={data.currencyCode}
                      value={item.amount}
                      className="font-semibold"
                    />
                    <span className="block text-xs text-slate-500">{item.percentage}%</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="grid min-h-60 place-items-center text-sm text-slate-500">
            No expenses for this period.
          </div>
        )}
      </Card>
      <Card className="min-w-0">
        <h3 className="font-black text-slate-950">Income vs. expenses</h3>
        <p className="mt-1 text-xs text-slate-500">
          {data.granularity === 'MONTH' ? 'Monthly' : 'Daily'} totals · {data.currencyCode}
        </p>
        <div className="mt-3 flex flex-wrap gap-4 text-xs font-semibold">
          <span className="text-emerald-700">● Income</span>
          <span className="text-red-600">● Expenses</span>
        </div>
        <div
          className="mt-4 h-[310px]"
          role="img"
          aria-label={`${data.period.toLowerCase()} income and expense bars. Exact daily or monthly values are available in the table below.`}
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={1}>
            <BarChart data={trendData} margin={{ top: 12, right: 4, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                fontSize={11}
                interval="preserveStartEnd"
                minTickGap={8}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                fontSize={11}
                width={56}
                tickFormatter={(value: number) =>
                  new Intl.NumberFormat('en', {
                    notation: 'compact',
                    maximumFractionDigits: 1,
                  }).format(value)
                }
              />
              <Tooltip
                cursor={{ fill: 'var(--chart-hover)' }}
                content={<MoneyTooltip currency={data.currencyCode} />}
              />
              <Bar
                dataKey="incomeValue"
                name="Income"
                fill="#059669"
                radius={[3, 3, 0, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              />
              <Bar
                dataKey="expenseValue"
                name="Expenses"
                fill="#dc2626"
                radius={[3, 3, 0, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <details className="mt-4 rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-bold text-brand-700">
            View exact figures as a table
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-right text-xs">
              <caption className="sr-only">
                Income, expenses and net cash flow in {data.currencyCode}
              </caption>
              <thead>
                <tr className="border-b">
                  <th className="py-2 text-left">Date</th>
                  <th className="px-2">Income</th>
                  <th className="px-2">Expenses</th>
                  <th className="pl-2">Net</th>
                </tr>
              </thead>
              <tbody>
                {data.trend.map((row) => (
                  <tr key={row.key} className="border-b border-slate-100">
                    <th scope="row" className="whitespace-nowrap py-2 text-left font-normal">
                      {row.key}
                    </th>
                    <td className="whitespace-nowrap px-2">
                      <BudgetMoney value={row.income} currency={data.currencyCode} />
                    </td>
                    <td className="whitespace-nowrap px-2">
                      <BudgetMoney value={row.expense} currency={data.currencyCode} />
                    </td>
                    <td className="whitespace-nowrap pl-2">
                      <BudgetMoney value={row.netCashFlow} currency={data.currencyCode} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Card>
    </div>
  );
}
