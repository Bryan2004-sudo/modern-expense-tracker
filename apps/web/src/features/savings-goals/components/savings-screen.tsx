'use client';
import { useState } from 'react';
import { Plus, Target } from 'lucide-react';
import type { CreateSavingsGoalInput, SavingsGoalDto } from '@expense-tracker/contracts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { Notice, LoadingState, EmptyState } from '@/components/ui/status';
import { PageHeading } from '@/features/shared/page-heading';
import { useAccounts } from '@/features/accounts/hooks/use-accounts';
import { useCurrencies } from '@/features/currencies/hooks/use-currencies';
import { useProfile } from '@/features/auth/hooks/use-profile';
import { useSavings, useSavingsAction } from '../hooks/use-savings';
import type { SavingsAction } from '../api/savings';
import { GoalForm } from './goal-form';
import { GoalProgress } from './goal-progress';
import { ContributionForm } from './contribution-form';
import { ContributionHistory } from './contribution-history';
export function SavingsScreen() {
  const [includeArchived, setIncludeArchived] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SavingsGoalDto | null>(null);
  const [contributing, setContributing] = useState<SavingsGoalDto | null>(null);
  const [history, setHistory] = useState<SavingsGoalDto | null>(null);
  const [archiving, setArchiving] = useState<SavingsGoalDto | null>(null);
  const [error, setError] = useState('');
  const goals = useSavings(includeArchived);
  const mutation = useSavingsAction();
  const profile = useProfile();
  const accounts = useAccounts();
  const currencies = useCurrencies();
  async function saveGoal(input: CreateSavingsGoalInput) {
    await mutation.mutateAsync(
      editing
        ? {
            kind: 'update',
            id: editing.id,
            input: {
              name: input.name,
              targetAmount: input.targetAmount,
              targetDate: input.targetDate,
            },
          }
        : { kind: 'create', input },
    );
    setFormOpen(false);
  }
  async function saveContribution(action: SavingsAction) {
    await mutation.mutateAsync(action);
    setContributing(null);
  }
  async function action(input: SavingsAction) {
    setError('');
    try {
      await mutation.mutateAsync(input);
      setArchiving(null);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The goal could not be updated.');
    }
  }
  return (
    <div className="space-y-6">
      <PageHeading
        eyebrow="Build your future"
        title="Savings goals"
        description="Give your savings a purpose. Track contributions toward a target without confusing earmarked money with your bank balance."
        actions={
          <Button
            disabled={mutation.isPending}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New goal
          </Button>
        }
      />
      {error ? <Notice tone="error" message={error} /> : null}
      <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600">
        <input
          type="checkbox"
          className="h-4 w-4 rounded accent-emerald-600"
          checked={includeArchived}
          onChange={(event) => setIncludeArchived(event.target.checked)}
        />
        Include archived goals
      </label>
      {goals.isPending ? (
        <LoadingState label="Loading your goals…" />
      ) : goals.isError ? (
        <Notice
          tone="error"
          message={goals.error?.message ?? 'The request could not be completed.'}
        />
      ) : goals.data?.length === 0 ? (
        <EmptyState
          title="What are you saving for?"
          description="Create an emergency fund, a travel target, or another personal savings goal. Contributions can be in different currencies."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {goals.data?.map((goal) => (
            <Card key={goal.id} className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Target className="h-5 w-5 shrink-0 text-brand-600" />
                    <h2 className="truncate text-lg font-black text-slate-950">{goal.name}</h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {goal.targetDate ? `Target date: ${goal.targetDate}` : 'No deadline'} ·{' '}
                    {goal.currencyCode}
                  </p>
                </div>
                <Badge
                  tone={goal.isArchived ? 'archived' : goal.isCompleted ? 'income' : 'neutral'}
                >
                  {goal.isArchived ? 'Archived' : goal.isCompleted ? 'Goal reached' : 'In progress'}
                </Badge>
              </div>
              <GoalProgress goal={goal} />
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                {!goal.isArchived ? (
                  <Button
                    size="sm"
                    disabled={mutation.isPending}
                    onClick={() => setContributing(goal)}
                  >
                    Add contribution
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    disabled={mutation.isPending}
                    onClick={() =>
                      void action({ kind: 'update', id: goal.id, input: { isArchived: false } })
                    }
                  >
                    Restore
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => setHistory(goal)}>
                  History ({goal.contributionCount})
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditing(goal);
                    setFormOpen(true);
                  }}
                >
                  Edit
                </Button>
                {!goal.isArchived ? (
                  <Button size="sm" variant="ghost" onClick={() => setArchiving(goal)}>
                    Archive
                  </Button>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}
      <Modal
        open={formOpen}
        title={editing ? 'Edit savings goal' : 'New savings goal'}
        onClose={() => {
          if (!mutation.isPending) setFormOpen(false);
        }}
      >
        {formOpen ? (
          profile.isPending ? (
            <LoadingState />
          ) : profile.isError ? (
            <Notice
              tone="error"
              message={profile.error?.message ?? 'The request could not be completed.'}
            />
          ) : (
            <GoalForm
              key={editing?.id ?? 'new'}
              goal={editing ?? undefined}
              baseCurrency={profile.data?.baseCurrency ?? 'PHP'}
              currencies={currencies.data ?? []}
              busy={mutation.isPending}
              onCancel={() => setFormOpen(false)}
              onSave={saveGoal}
            />
          )
        ) : null}
      </Modal>
      <Modal
        open={Boolean(contributing)}
        title={`Contribute to ${contributing?.name ?? 'goal'}`}
        onClose={() => {
          if (!mutation.isPending) setContributing(null);
        }}
      >
        {contributing ? (
          accounts.isPending || profile.isPending ? (
            <LoadingState />
          ) : accounts.isError || profile.isError ? (
            <Notice tone="error" message="Account information could not be loaded." />
          ) : (
            <ContributionForm
              key={contributing.id}
              goal={contributing}
              accounts={accounts.data ?? []}
              currencies={currencies.data ?? []}
              timeZone={profile.data?.timeZone ?? 'UTC'}
              busy={mutation.isPending}
              onCancel={() => setContributing(null)}
              onSave={saveContribution}
            />
          )
        ) : null}
      </Modal>
      <Modal
        open={Boolean(history)}
        title={`${history?.name ?? 'Goal'} contributions`}
        onClose={() => setHistory(null)}
      >
        {history ? <ContributionHistory key={history.id} goal={history} /> : null}
      </Modal>
      <Modal
        open={Boolean(archiving)}
        title="Archive this goal?"
        description="Its contributions remain saved. You can restore it from the archived view. Account balances and transactions will not change."
        onClose={() => {
          if (!mutation.isPending) setArchiving(null);
        }}
      >
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            disabled={mutation.isPending}
            onClick={() => setArchiving(null)}
          >
            Cancel
          </Button>
          <Button
            disabled={mutation.isPending}
            onClick={() => {
              if (archiving) void action({ kind: 'archive', id: archiving.id });
            }}
          >
            Archive goal
          </Button>
        </div>
      </Modal>
    </div>
  );
}
