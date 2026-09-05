'use client';

import type {
  CategoryDto,
  CategoryType,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '@expense-tracker/contracts';
import { Archive, ArchiveRestore, LockKeyhole, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { EmptyState, LoadingState, Notice } from '@/components/ui/status';
import { CategoryForm } from '@/features/categories/components/category-form';
import {
  useCategories,
  useCreateCategory,
  useDeleteCategory,
  useUpdateCategory,
} from '@/features/categories/hooks/use-categories';

export default function CategoriesPage() {
  const [includeArchived, setIncludeArchived] = useState(false);
  const [type, setType] = useState<CategoryType | undefined>();
  const [editing, setEditing] = useState<CategoryDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const categories = useCategories(includeArchived, type);
  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();
  const deleteMutation = useDeleteCategory();

  function openCreate(): void {
    setEditing(null);
    setFormOpen(true);
    setNotice('');
  }
  function openEdit(category: CategoryDto): void {
    setEditing(category);
    setFormOpen(true);
    setNotice('');
  }
  async function save(input: CreateCategoryInput | UpdateCategoryInput): Promise<void> {
    if (editing) await updateMutation.mutateAsync({ id: editing.id, input });
    else await createMutation.mutateAsync(input as CreateCategoryInput);
    setFormOpen(false);
    setNotice(editing ? 'Category updated.' : 'Custom category created.');
  }
  async function remove(category: CategoryDto): Promise<void> {
    if (!window.confirm(`Remove ${category.name}? Used or default categories will be archived.`))
      return;
    const result = await deleteMutation.mutateAsync(category.id);
    setNotice(
      result.disposition === 'archived'
        ? 'Category archived to protect history.'
        : 'Unused custom category deleted.',
    );
  }
  async function toggleArchive(category: CategoryDto): Promise<void> {
    await updateMutation.mutateAsync({
      id: category.id,
      input: { isArchived: !category.isArchived },
    });
    setNotice(category.isArchived ? 'Category restored.' : 'Category archived.');
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-brand-700">
            Organization
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">Categories</h1>
          <p className="mt-2 text-sm text-slate-500">
            Use built-in categories or add your own income and expense labels.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Custom category
        </Button>
      </header>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => setType(undefined)}
          size="sm"
          variant={type === undefined ? 'primary' : 'secondary'}
        >
          All
        </Button>
        <Button
          onClick={() => setType('EXPENSE')}
          size="sm"
          variant={type === 'EXPENSE' ? 'primary' : 'secondary'}
        >
          Expenses
        </Button>
        <Button
          onClick={() => setType('INCOME')}
          size="sm"
          variant={type === 'INCOME' ? 'primary' : 'secondary'}
        >
          Income
        </Button>
        <label className="ml-auto flex items-center gap-2 text-sm font-semibold text-slate-600">
          <input
            checked={includeArchived}
            className="h-4 w-4 accent-brand-600"
            onChange={(event) => setIncludeArchived(event.target.checked)}
            type="checkbox"
          />{' '}
          Show archived
        </label>
      </div>
      {notice ? <Notice message={notice} /> : null}
      {categories.isError ? (
        <Notice
          message={
            categories.error instanceof Error
              ? categories.error.message
              : 'Categories could not be loaded.'
          }
          tone="error"
        />
      ) : null}
      {categories.isLoading ? <LoadingState label="Loading categories..." /> : null}
      {categories.data?.length === 0 ? (
        <EmptyState
          title="No categories in this view"
          description="Change the filters or create a custom category."
          action={
            <Button onClick={openCreate}>
              <Tags className="h-4 w-4" /> Create category
            </Button>
          }
        />
      ) : null}
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {categories.data?.map((category) => (
          <Card className={category.isArchived ? 'opacity-70' : ''} key={category.id}>
            <div className="flex items-start justify-between gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-700">
                <Tags className="h-5 w-5" />
              </span>
              <div className="flex gap-2">
                <Badge tone={category.type === 'INCOME' ? 'income' : 'expense'}>
                  {category.type}
                </Badge>
                {category.isArchived ? <Badge tone="archived">Archived</Badge> : null}
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <p className="font-black text-slate-900">{category.name}</p>
              {category.source === 'DEFAULT' ? (
                <LockKeyhole className="h-3.5 w-3.5 text-slate-400" aria-label="Default category" />
              ) : null}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {category.source === 'DEFAULT' ? 'Built-in category' : 'Custom category'} ·{' '}
              {category.usageCount} transaction{category.usageCount === 1 ? '' : 's'} ·{' '}
              {category.budgetCount ?? 0} budgets
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {category.source === 'CUSTOM' && !category.isArchived ? (
                <Button onClick={() => openEdit(category)} size="sm" variant="secondary">
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
              ) : null}
              <Button onClick={() => void toggleArchive(category)} size="sm" variant="secondary">
                {category.isArchived ? (
                  <ArchiveRestore className="h-4 w-4" />
                ) : (
                  <Archive className="h-4 w-4" />
                )}
                {category.isArchived ? 'Restore' : 'Archive'}
              </Button>
              {category.source === 'CUSTOM' ? (
                <Button onClick={() => void remove(category)} size="sm" variant="ghost">
                  <Trash2 className="h-4 w-4" /> Remove
                </Button>
              ) : null}
            </div>
          </Card>
        ))}
      </section>
      <Modal
        description="Custom categories belong only to your profile."
        onClose={() => setFormOpen(false)}
        open={formOpen}
        title={editing ? 'Edit category' : 'Create custom category'}
      >
        <CategoryForm
          category={editing ?? undefined}
          key={editing?.id ?? 'new'}
          onCancel={() => setFormOpen(false)}
          onSubmit={save}
          submitting={createMutation.isPending || updateMutation.isPending}
        />
      </Modal>
    </div>
  );
}
