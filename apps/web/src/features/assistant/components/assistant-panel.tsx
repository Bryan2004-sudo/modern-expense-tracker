'use client';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { MessageCircle, ArrowRight } from 'lucide-react';
import { dateInTimeZone } from '@expense-tracker/contracts';
import type {
  SpendingInsightsDto,
  BudgetSummaryDto,
  SavingsGoalDto,
} from '@expense-tracker/contracts';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/status';
import { useProfile } from '@/features/auth/hooks/use-profile';
import { DraftReview } from '@/features/transactions/components/draft-review';
import { apiRequest, queryString } from '@/lib/api/http-client';
import { assistantDestinations, interpretAssistant } from '../assistant-rules';
import type { AssistantIntent } from '../assistant-rules';
import { BudgetDraftReview } from './budget-draft-review';
interface Answer {
  title: string;
  lines: string[];
  href?: string;
  period?: string;
  date?: string;
}
export function AssistantPanel() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [draft, setDraft] = useState<AssistantIntent | null>(null);
  const [review, setReview] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const profile = useProfile();
  const router = useRouter();
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  function close() {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setOpen(false);
    setAnswer(null);
    setDraft(null);
    setInput('');
    setError('');
  }
  function navigate(href: string) {
    close();
    router.push(href);
  }
  async function ask(message: string) {
    if (!profile.data || busy) return;
    active.current?.abort();
    const request = new AbortController();
    active.current = request;
    setInput(message);
    setError('');
    setAnswer(null);
    setDraft(null);
    const today = dateInTimeZone(new Date(), profile.data.timeZone);
    const intent = interpretAssistant(message, today);
    if (intent.kind === 'navigate') {
      setAnswer({
        title: intent.label,
        lines: ['Open the existing Ledgerly page. No financial data has changed.'],
        href: intent.href,
      });
      return;
    }
    if (intent.kind === 'help') {
      setAnswer({ title: 'Supported guidance', lines: [intent.message] });
      return;
    }
    if (intent.kind === 'transaction' || intent.kind === 'budget-draft') {
      setDraft(intent);
      return;
    }
    setBusy(true);
    try {
      let next: Answer;
      if (intent.kind === 'summary') {
        const data = await apiRequest<SpendingInsightsDto>(
          `/insights${queryString({ period: intent.period, date: intent.date })}`,
          { signal: request.signal },
        );
        next = {
          title: `Verified ${data.current.period.toLowerCase()} summary`,
          lines: [
            `${data.current.from} to ${data.current.to} · ${data.current.timeZone} · ${data.current.currencyCode}`,
            ...data.insights.map((item) => item.explanation),
            data.comparisonNotice,
            `Retrieved ${data.generatedAt}. Local rules, not AI advice.`,
          ],
          href: `/analytics?period=${intent.period}&date=${intent.date}`,
          period: intent.period,
          date: intent.date,
        };
      } else if (intent.kind === 'budgets') {
        const data = await apiRequest<BudgetSummaryDto>(
          `/budgets/summary${queryString({ month: intent.month })}`,
          { signal: request.signal },
        );
        const exceeded = data.items.filter((item) => item.isOverBudget);
        next = {
          title: `Budgets · ${data.month}`,
          lines: exceeded.length
            ? exceeded.map(
                (item) =>
                  `${item.category.name}: ${data.currencyCode} ${item.overBudgetAmount} over its limit.`,
              )
            : [
                'No exceeded category budgets were found. Categories without a budget are not covered by that statement.',
              ],
          href: `/budgets?month=${data.month}`,
        };
      } else {
        const goals = await apiRequest<SavingsGoalDto[]>('/savings-goals?includeArchived=false', {
          signal: request.signal,
        });
        next = {
          title: 'Saved goal progress',
          lines: goals.length
            ? goals.map(
                (goal) =>
                  `${goal.name}: ${goal.currencyCode} ${goal.currentAmount} of ${goal.targetAmount} (${goal.progressPercentage}%).`,
              )
            : ['No active savings goals found.'],
          href: '/savings-goals',
        };
      }
      if (!request.signal.aborted && active.current === request) setAnswer(next);
    } catch (caught: unknown) {
      if (!request.signal.aborted && active.current === request)
        setError(
          caught instanceof Error
            ? caught.message
            : 'The verified data could not be retrieved. No result was invented.',
        );
    } finally {
      if (active.current === request) {
        setBusy(false);
        active.current = null;
      }
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(input);
  }
  return (
    <>
      <Button
        className="fixed bottom-4 right-4 z-30 shadow-lg print:hidden sm:bottom-6 sm:right-6"
        aria-label="Open Ledgerly Assistant"
        onClick={() => setOpen(true)}
      >
        <MessageCircle className="h-5 w-5" />
        <span className="hidden sm:inline">Ask Ledgerly</span>
      </Button>
      <Modal
        side
        open={open}
        onClose={close}
        title="Ledgerly Assistant"
        description="Guided shortcuts and verified summaries. Rule-based, not generative AI. Chat is not stored."
      >
        <div className="space-y-5">
          <form className="space-y-2" onSubmit={submit}>
            <label htmlFor="assistant-command" className="text-sm font-bold">
              What would you like to do?
            </label>
            <Input
              id="assistant-command"
              value={input}
              maxLength={300}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Show my spending this month"
            />
            <Button type="submit" disabled={busy || !profile.data || !input.trim()}>
              {busy ? 'Retrieving verified data…' : 'Continue'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
          <p className="text-xs text-slate-500">
            Try “add PHP 150 for lunch today”, “show my spending last week”, “which budgets am I
            over”, or “set PHP 3000 transportation budget this month”. Account and category
            selection happen in the review form.
          </p>
          {profile.isError ? (
            <Notice
              tone="error"
              message="Could not load your profile. Try reopening the assistant after your connection is restored."
            />
          ) : null}
          {error ? <Notice tone="error" message={error} /> : null}
          {answer ? (
            <div
              aria-live="polite"
              className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
            >
              <h3 className="font-bold">{answer.title}</h3>
              {answer.lines.map((line, index) => (
                <p className="break-words text-sm leading-6" key={index}>
                  {line}
                </p>
              ))}
              {answer.href ? (
                <Button
                  size="sm"
                  onClick={() => {
                    const href = answer.href!;
                    // The event covers navigation to an already mounted reporting panel.
                    if (answer.period && answer.date)
                      window.dispatchEvent(
                        new CustomEvent('ledgerly-report-selection', {
                          detail: { period: answer.period, date: answer.date },
                        }),
                      );
                    navigate(href);
                  }}
                >
                  Open in Ledgerly
                </Button>
              ) : null}
            </div>
          ) : null}
          {draft && (draft.kind === 'transaction' || draft.kind === 'budget-draft') ? (
            <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <h3 className="font-bold text-amber-800">Prepared draft — not saved</h3>
              <p className="text-sm text-amber-800">
                {draft.kind === 'transaction'
                  ? `${draft.draft.currencyCode ?? 'Currency needs review'} ${draft.draft.amount} · ${draft.draft.occurredOn} · ${draft.draft.notes}`
                  : `${draft.currencyCode ?? 'Base currency'} ${draft.amount} · ${draft.categoryName} · ${draft.month}`}
              </p>
              <Button
                onClick={() => {
                  setOpen(false);
                  setReview(true);
                }}
              >
                Review {draft.kind === 'transaction' ? 'transaction' : 'budget'} form
              </Button>
            </div>
          ) : null}
          <div>
            <h3 className="mb-2 text-sm font-bold">Quick access to every feature</h3>
            <div className="grid grid-cols-2 gap-2">
              {assistantDestinations.map((item) => (
                <Button
                  key={item.href}
                  size="sm"
                  variant="secondary"
                  onClick={() => navigate(item.href)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={() => void ask('show my goal progress')}>
              Goal progress
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void ask('which budgets am I over')}>
              Over-budget check
            </Button>
          </div>
          <p className="text-xs text-slate-500">
            No external language-model requests. Read-only summaries can become outdated after
            edits; ask again to retrieve a fresh result. No chat command deletes records or sends
            money.
          </p>
        </div>
      </Modal>
      <Modal
        open={review}
        busy={reviewBusy}
        onClose={() => {
          if (!reviewBusy) {
            setReview(false);
            setDraft(null);
          }
        }}
        title="Review before saving"
        description="Only the existing form can save this draft."
      >
        {draft?.kind === 'transaction' ? (
          <DraftReview
            onBusyChange={setReviewBusy}
            draft={draft.draft}
            onCancel={() => {
              setReview(false);
              setDraft(null);
            }}
            onSaved={() => {
              setReview(false);
              setDraft(null);
              setAnswer({
                title: 'Transaction saved',
                lines: ['Ledgerly confirmed the transaction was saved.'],
                href: '/transactions',
              });
              setOpen(true);
            }}
          />
        ) : null}
        {draft?.kind === 'budget-draft' ? (
          <BudgetDraftReview
            onBusyChange={setReviewBusy}
            draft={draft}
            onCancel={() => {
              setReview(false);
              setDraft(null);
            }}
            onSaved={() => {
              setReview(false);
              setDraft(null);
              setAnswer({
                title: 'Budget saved',
                lines: ['Ledgerly confirmed the monthly budget was saved.'],
                href: '/budgets',
              });
              setOpen(true);
            }}
          />
        ) : null}
      </Modal>
    </>
  );
}
