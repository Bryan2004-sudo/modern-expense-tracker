'use client';
import { useEffect } from 'react';
import { createBudgetSchema } from '@expense-tracker/contracts';
import { BudgetForm } from '@/features/budgets/components/budget-form';
import { useCategories } from '@/features/categories/hooks/use-categories';
import { useProfile } from '@/features/auth/hooks/use-profile';
import { useBudgetSummary, useCreateBudget } from '@/features/budgets/hooks/use-budgets';
import { LoadingState, Notice } from '@/components/ui/status';
import type { AssistantIntent } from '../assistant-rules';
export function BudgetDraftReview({
  draft,
  onCancel,
  onSaved,
  onBusyChange,
}: {
  draft: Extract<
    AssistantIntent,
    {
      kind: 'budget-draft';
    }
  >;
  onCancel: () => void;
  onSaved: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const profile = useProfile(),
    categories = useCategories(false, 'EXPENSE'),
    summary = useBudgetSummary(draft.month),
    create = useCreateBudget();
  useEffect(() => {
    onBusyChange?.(create.isPending);
  }, [create.isPending, onBusyChange]);
  if (profile.isPending || categories.isPending || summary.isPending) return <LoadingState />;
  if (profile.isError || categories.isError || summary.isError)
    return (
      <Notice
        tone="error"
        message="Could not load your budget review form. Nothing was saved. Close this draft and try again."
      />
    );
  if (draft.currencyCode && draft.currencyCode !== profile.data?.baseCurrency)
    return (
      <Notice
        tone="error"
        message={`Budgets use your ${profile.data?.baseCurrency} reporting currency. This draft says ${draft.currencyCode}; please start again with the intended base-currency amount.`}
      />
    );
  return (
    <BudgetForm
      month={draft.month}
      currencyCode={profile.data?.baseCurrency ?? ''}
      categories={categories.data ?? []}
      budgetedCategoryIds={summary.data?.items.map((item) => item.category.id) ?? []}
      draft={draft}
      submitting={create.isPending}
      onCancel={() => {
        if (!create.isPending) onCancel();
      }}
      onSubmit={async (input) => {
        await create.mutateAsync(createBudgetSchema.parse(input));
        onSaved();
      }}
    />
  );
}
