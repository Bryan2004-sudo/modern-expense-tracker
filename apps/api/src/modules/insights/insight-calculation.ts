import type {
  AnalyticsOverviewDto,
  SpendingInsightsDto,
  SpendingInsightDto,
} from '@expense-tracker/contracts';
import { moneyString, moneyUnits } from '../../shared/utils/fixed-money';
function display(value: string, currency: string): string {
  const [whole, fraction = '0000'] = value.split('.');
  return `${currency} ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction.padEnd(4, '0')}`;
}
/** BigInt ratios keep huge DECIMAL(19,4) values out of floating-point arithmetic. */
export function changePercent(delta: bigint, prior: bigint): string | null {
  if (prior <= 0n) return null;
  const abs = delta < 0n ? -delta : delta;
  const hundredths = (abs * 10000n + prior / 2n) / prior;
  return `${delta < 0n && hundredths !== 0n ? '-' : ''}${hundredths / 100n}.${String(hundredths % 100n).padStart(2, '0')}`;
}
export function explainSpending(
  current: AnalyticsOverviewDto,
  previous: AnalyticsOverviewDto | null,
  generatedAt: string,
  today: string,
): SpendingInsightsDto {
  const insights: SpendingInsightDto[] = [];
  const expense = moneyUnits(current.totalExpense);
  const income = moneyUnits(current.totalIncome);
  const difference = previous ? expense - moneyUnits(previous.totalExpense) : null;
  const change =
    difference !== null && previous
      ? changePercent(difference, moneyUnits(previous.totalExpense))
      : null;
  const incomplete = current.to >= today;
  const comparisonNotice = previous
    ? `${current.from}–${current.to} compared with ${previous.from}–${previous.to}. ${incomplete ? 'The selected period is not yet complete; this is a full-period comparison, not an elapsed-day comparison.' : 'Both calendar periods have ended.'} Transfers and opening balances are excluded.`
    : 'No prior supported period is available. Transfers and opening balances are excluded.';
  if (!current.transactionCount) {
    insights.push({
      code: 'EMPTY',
      title: 'No recorded activity',
      tone: 'neutral',
      explanation:
        'No income or expenses are recorded for this period. This does not establish that no spending occurred.',
    });
  } else {
    const net = income - expense;
    insights.push({
      code: 'NET',
      title:
        net < 0n
          ? 'Expenses exceeded income'
          : net === 0n
            ? 'Income and expenses match'
            : 'Income exceeded expenses',
      tone: net < 0n ? 'caution' : net > 0n ? 'positive' : 'neutral',
      explanation: `Recorded income is ${display(current.totalIncome, current.currencyCode)} and expenses are ${display(current.totalExpense, current.currencyCode)}. Net cash flow is ${display(moneyString(net), current.currencyCode)}; it is not an account balance or a savings-goal contribution.`,
    });
    if (previous && difference !== null) {
      const abs = difference < 0n ? -difference : difference;
      const trend =
        difference > 0n ? 'increased' : difference < 0n ? 'decreased' : 'did not change';
      const ratio =
        change === null
          ? 'A percentage change is not available because the previous recorded expense total is zero.'
          : `The change is ${change}%.`;
      insights.push({
        code: 'COMPARISON',
        title: 'Expense comparison',
        tone: 'neutral',
        explanation: `Recorded expenses ${trend}${difference === 0n ? '' : ` by ${display(moneyString(abs), current.currencyCode)}`} against the previous calendar period. ${ratio}`,
      });
    }
    const largest = current.categories[0];
    if (largest && expense > 0n)
      insights.push({
        code: 'TOP_CATEGORY',
        title: 'Largest recorded expense category',
        tone: 'neutral',
        explanation: `${largest.categoryName} accounts for ${display(largest.amount, current.currencyCode)} (${largest.percentage}%) of recorded expenses. This describes your records; it is not a judgment about that category.`,
      });
  }
  return {
    method: 'RULE_BASED',
    generatedAt,
    current,
    previous,
    expenseDifference: difference === null ? null : moneyString(difference),
    expenseChangePercentage: change,
    comparisonNotice,
    insights,
  };
}
