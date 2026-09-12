'use client';
import { useEffect } from 'react';
import type { TransactionDraft } from '@expense-tracker/contracts';
import { createTransactionSchema, transactionDraftSchema } from '@expense-tracker/contracts';
import { useAccounts } from '@/features/accounts/hooks/use-accounts';
import { useCategories } from '@/features/categories/hooks/use-categories';
import { useProfile } from '@/features/auth/hooks/use-profile';
import { useCreateTransaction } from '../hooks/use-transactions';
import { TransactionForm } from './transaction-form';
import { LoadingState, Notice } from '@/components/ui/status';
import { Button } from '@/components/ui/button';
export function DraftReview({
  draft,
  onCancel,
  onSaved,
  onBusyChange,
}: {
  draft: TransactionDraft;
  onCancel: () => void;
  onSaved: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const accounts = useAccounts(false),
    categories = useCategories(false),
    profile = useProfile();
  const create = useCreateTransaction();
  useEffect(() => {
    onBusyChange?.(create.isPending);
  }, [create.isPending, onBusyChange]);
  const parsed = transactionDraftSchema.safeParse(draft);
  if (!parsed.success)
    return (
      <Notice
        tone="error"
        message="The suggested draft is invalid. Discard it and enter the transaction manually."
      />
    );
  if (accounts.isPending || categories.isPending || profile.isPending)
    return <LoadingState label="Loading your accounts and categories for review…" />;
  if (accounts.isError || categories.isError || profile.isError)
    return (
      <div className="space-y-3">
        <Notice tone="error" message="Could not load your review form. Nothing was saved." />
        <Button
          onClick={() => {
            void accounts.refetch();
            void categories.refetch();
            void profile.refetch();
          }}
        >
          Retry
        </Button>
      </div>
    );
  return (
    <TransactionForm
      accounts={accounts.data ?? []}
      categories={categories.data ?? []}
      baseCurrencyCode={profile.data?.baseCurrency ?? ''}
      draft={parsed.data}
      submitting={create.isPending}
      onCancel={() => {
        if (!create.isPending) onCancel();
      }}
      onSubmit={async (input) => {
        await create.mutateAsync(createTransactionSchema.parse(input));
        onSaved();
      }}
    />
  );
}
