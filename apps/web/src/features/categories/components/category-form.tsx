'use client';

import type {
  CategoryDto,
  CategoryType,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '@expense-tracker/contracts';
import { LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Notice } from '@/components/ui/status';

interface CategoryFormProps {
  category?: CategoryDto;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (input: CreateCategoryInput | UpdateCategoryInput) => Promise<void>;
}

export function CategoryForm({ category, submitting, onCancel, onSubmit }: CategoryFormProps) {
  const [name, setName] = useState(category?.name ?? '');
  const [type, setType] = useState<CategoryType>(category?.type ?? 'EXPENSE');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Category name is required.');
      return;
    }
    try {
      await onSubmit({ name: name.trim(), type });
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The category could not be saved.');
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field htmlFor="category-name" label="Category name">
        <Input
          autoFocus
          id="category-name"
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          placeholder="Groceries"
          value={name}
        />
      </Field>
      <Field htmlFor="category-type" label="Category type">
        <Select
          disabled={Boolean(
            category && (category.usageCount > 0 || (category.budgetCount ?? 0) > 0),
          )}
          id="category-type"
          onChange={(event) => setType(event.target.value as CategoryType)}
          value={type}
        >
          <option value="EXPENSE">Expense</option>
          <option value="INCOME">Income</option>
        </Select>
      </Field>
      {category && (category.usageCount > 0 || (category.budgetCount ?? 0) > 0) ? (
        <p className="text-xs text-slate-500">
          The type is locked because this category is already used by transactions or budgets.
        </p>
      ) : null}
      {error ? <Notice message={error} tone="error" /> : null}
      <div className="flex justify-end gap-2 pt-2">
        <Button onClick={onCancel} variant="secondary">
          Cancel
        </Button>
        <Button disabled={submitting} type="submit">
          {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
          {category ? 'Save changes' : 'Create category'}
        </Button>
      </div>
    </form>
  );
}
