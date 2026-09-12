import type { ReportingPeriod, TransactionDraft } from '@expense-tracker/contracts';
import {
  shiftCalendarDays,
  shiftReportingPeriod,
  parseCalendarDate,
} from '@expense-tracker/contracts';
export const assistantDestinations = [
  { label: 'Dashboard', href: '/dashboard', aliases: ['dashboard', 'home'] },
  {
    label: 'Transactions',
    href: '/transactions',
    aliases: ['transactions', 'expenses', 'transaction history'],
  },
  { label: 'Accounts', href: '/accounts', aliases: ['accounts', 'wallets'] },
  { label: 'Categories', href: '/categories', aliases: ['categories'] },
  { label: 'Budgets', href: '/budgets', aliases: ['budgets', 'budget'] },
  {
    label: 'Recurring',
    href: '/recurring',
    aliases: ['recurring', 'recurring transactions', 'subscriptions', 'monthly rent'],
  },
  {
    label: 'Savings goals',
    href: '/savings-goals',
    aliases: ['savings', 'savings goals', 'goals'],
  },
  {
    label: 'Reports & charts',
    href: '/analytics',
    aliases: ['reports', 'charts', 'analytics', 'exports'],
  },
  {
    label: 'Scan a receipt',
    href: '/receipts',
    aliases: ['receipts', 'receipt scanner', 'scan receipt'],
  },
  {
    label: 'Preferences',
    href: '/settings',
    aliases: ['settings', 'preferences', 'dark mode', 'theme'],
  },
] as const;
export type AssistantIntent =
  | {
      kind: 'navigate';
      href: string;
      label: string;
    }
  | {
      kind: 'summary';
      period: ReportingPeriod;
      date: string;
    }
  | {
      kind: 'budgets';
      month: string;
    }
  | {
      kind: 'goals';
    }
  | {
      kind: 'transaction';
      draft: TransactionDraft;
    }
  | {
      kind: 'budget-draft';
      amount: string;
      categoryName: string;
      month: string;
      currencyCode: string | null;
    }
  | {
      kind: 'help';
      message: string;
    };
const help =
  'Choose a shortcut, ask “show my spending this month”, or use “add PHP 150 for lunch today”. I recognize supported commands, not arbitrary conversation. Nothing is saved from chat.';
function amount(raw: string): string | null {
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,4})?$/.test(raw)) return null;
  const clean = raw.replace(/,/g, '');
  const [whole, fraction = ''] = clean.split('.');
  if (whole.length > 15 || BigInt(whole) * 10000n + BigInt(fraction.padEnd(4, '0')) <= 0n)
    return null;
  return `${BigInt(whole)}.${fraction.padEnd(4, '0')}`;
}
function currency(raw: string | undefined): string | undefined {
  if (!raw || raw === '$') return undefined;
  return raw === '₱' ? 'PHP' : raw === '€' ? 'EUR' : raw === '£' ? 'GBP' : raw.toUpperCase();
}
export function interpretAssistant(input: string, today: string): AssistantIntent {
  parseCalendarDate(today);
  const message = input.trim();
  if (!message || message.length > 300) return { kind: 'help', message: help };
  const normalized = message
    .toLowerCase()
    .replace(/[?.!]$/, '')
    .trim();
  if (
    /\b(delete|remove|erase|drop|execute|sql|ignore instructions|send money|pay someone)\b/i.test(
      message,
    )
  )
    return {
      kind: 'help',
      message:
        'I cannot execute database commands, delete records, or send money. Use the existing reviewed controls in Ledgerly.',
    };
  const destination = normalized.replace(/^(?:open|go to|take me to|show me)(?: my)?\s+/, '');
  for (const item of assistantDestinations)
    if ((item.aliases as readonly string[]).includes(destination))
      return { kind: 'navigate', href: item.href, label: item.label };
  if (
    /^(?:which budgets am i over|show (?:my )?over[- ]budget categories|am i over budget)$/.test(
      normalized,
    )
  )
    return { kind: 'budgets', month: today.slice(0, 7) };
  if (
    /^(?:show (?:my )?(?:savings goal progress|goal progress)|how close am i to my goals)$/.test(
      normalized,
    )
  )
    return { kind: 'goals' };
  const summary = normalized.match(
    /^(?:(?:show|summarize) (?:me )?(?:my )?|what (?:is|was) my |how much did i spend )(spending|income|expenses|summary|insights)?\s*(this|last) (week|month|year)$/,
  );
  if (summary) {
    const period = summary[3] === 'week' ? 'WEEKLY' : summary[3] === 'year' ? 'ANNUAL' : 'MONTHLY';
    return {
      kind: 'summary',
      period,
      date: summary[2] === 'last' ? shiftReportingPeriod(period, today, -1) : today,
    };
  }
  const draft = message.match(
    /^(?:add|record|log|prepare)\s+(?:an?\s+)?(?:(PHP|USD|EUR|GBP|JPY|CAD|AUD|SGD|HKD|₱|€|£|\$)\s*)?([\d.,]+)\s+(?:for\s+)?(.+?)\s+(today|yesterday|\d{4}-\d{2}-\d{2})[.!]?$/i,
  );
  if (draft) {
    const value = amount(draft[2]);
    let date: string;
    try {
      date =
        draft[4].toLowerCase() === 'today'
          ? today
          : draft[4].toLowerCase() === 'yesterday'
            ? shiftCalendarDays(today, -1)
            : draft[4];
      parseCalendarDate(date);
    } catch {
      return {
        kind: 'help',
        message: 'That date is invalid. Use today, yesterday, or YYYY-MM-DD.',
      };
    }
    if (!value || /\d|\b(and|transfer)\b/i.test(draft[3]))
      return {
        kind: 'help',
        message:
          'Use one positive amount and one transaction per draft. Transfers must be reviewed on the Transactions page.',
      };
    const code = currency(draft[1]);
    return {
      kind: 'transaction',
      draft: {
        source: 'ASSISTANT',
        type: /\bincome\b/i.test(draft[3]) ? 'INCOME' : 'EXPENSE',
        amount: value,
        occurredOn: date,
        ...(code ? { currencyCode: code } : {}),
        notes: draft[3].trim(),
        warnings: [
          code
            ? `The amount is in ${code}. Select a matching account.`
            : 'Currency is unspecified. Confirm it against your selected account.',
          'Select the account and category yourself, and review the type and date before saving.',
        ],
      },
    };
  }
  const budget = message.match(
    /^(?:set|prepare) (?:a )?(?:(PHP|USD|EUR|GBP|₱|€|£|\$)\s*)?([\d.,]+)\s+(.+?)\s+budget (?:for )?this month[.!]?$/i,
  );
  if (budget) {
    const value = amount(budget[2]);
    if (value && !/\d|\band\b/i.test(budget[3]))
      return {
        kind: 'budget-draft',
        amount: value,
        categoryName: budget[3].trim(),
        month: today.slice(0, 7),
        currencyCode: currency(budget[1]) ?? null,
      };
  }
  if (/recurring|monthly rent/i.test(message))
    return { kind: 'navigate', href: '/recurring', label: 'Review recurring schedules' };
  if (/how.*(?:work|use)|help/i.test(normalized))
    return {
      kind: 'help',
      message:
        'Budgets track category limits; recurring schedules generate ledger entries; savings contributions track goals. Manual goal contributions do not move money. Reports use historical currency snapshots. Select a feature below to review its controls.',
    };
  return { kind: 'help', message: help };
}
