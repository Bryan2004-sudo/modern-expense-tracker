'use client';
import {
  createBudgetSchema,
  updateBudgetSchema,
  type BudgetProgressDto,
  type CategoryDto,
  type CreateBudgetInput,
  type UpdateBudgetInput,
} from '@expense-tracker/contracts';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { budgetMonthLabel } from '../utils/budget-display';
interface BudgetFormProps {
  budget?: BudgetProgressDto;
  draft?: {
    amount: string;
    categoryName: string;
  };
  month: string;
  currencyCode: string;
  categories: CategoryDto[];
  budgetedCategoryIds: string[];
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (input: CreateBudgetInput | UpdateBudgetInput) => Promise<void>;
}
export function BudgetForm({
  budget,
  draft,
  month,
  currencyCode,
  categories,
  budgetedCategoryIds,
  submitting,
  onCancel,
  onSubmit,
}: BudgetFormProps) {
  const [categoryId, setCategoryId] = useState(budget?.category.id ?? '');
  const [amount, setAmount] = useState(budget?.amount ?? draft?.amount ?? '');
  const [error, setError] = useState('');
  const available = categories.filter(
    (category) =>
      category.type === 'EXPENSE' &&
      !category.isArchived &&
      !budgetedCategoryIds.includes(category.id),
  );
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;
    setError('');
    const parsed = budget
      ? updateBudgetSchema.safeParse({ amount })
      : createBudgetSchema.safeParse({ amount, categoryId, month });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the budget details.');
      return;
    }
    try {
      await onSubmit(parsed.data);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The budget could not be saved.');
    }
  }
  return (
    <form className="space-y-4" noValidate onSubmit={submit}>
      {draft ? (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          Assistant draft, not saved. Requested category: {draft.categoryName}. Select the actual
          category and review the amount in {currencyCode} before clicking Create budget.
        </p>
      ) : null}
      <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
        {budgetMonthLabel(month)} · Budget in {currencyCode}
      </p>
      <Field htmlFor="budget-category" label="Expense category">
        <Select
          autoFocus={!budget}
          disabled={Boolean(budget) || submitting}
          id="budget-category"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
        >
          <option value="">Select an expense category</option>
          {budget ? (
            <option value={budget.category.id}>
              {budget.category.name}
              {budget.category.isArchived ? ' (archived)' : ''}
            </option>
          ) : (
            available.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))
          )}
        </Select>
      </Field>
      {!budget && available.length === 0 ? (
        <p className="text-sm text-amber-800">
          Every active expense category already has a budget, or none is available.{' '}
          <Link className="underline" href="/categories">
            Manage categories
          </Link>
          .
        </p>
      ) : null}
      <Field
        htmlFor="budget-amount"
        label={`Budget amount (${currencyCode})`}
        hint="Positive amount; up to four decimal places. This sets a limit, not a transaction."
      >
        <Input
          autoFocus={Boolean(budget)}
          disabled={submitting}
          id="budget-amount"
          inputMode="decimal"
          maxLength={20}
          value={amount}
          placeholder="8000.00"
          onChange={(event) => setAmount(event.target.value)}
        />
      </Field>
      {budget ? (
        <p className="text-xs text-slate-500">
          Category and month stay fixed. To move this plan, delete it and create another.
          Transactions are never deleted with a budget.
        </p>
      ) : null}
      {error ? (
        <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2 pt-2">
        <Button disabled={submitting} onClick={onCancel} variant="secondary">
          Cancel
        </Button>
        <Button disabled={submitting || (!budget && available.length === 0)} type="submit">
          {submitting ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
          {budget ? 'Save budget' : 'Create budget'}
        </Button>
      </div>
    </form>
  );
}
