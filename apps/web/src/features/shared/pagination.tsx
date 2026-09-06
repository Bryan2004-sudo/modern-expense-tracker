import type { PaginationMeta } from '@expense-tracker/contracts';
import { Button } from '@/components/ui/button';
export function Pagination({
  meta,
  onPage,
  disabled = false,
}: {
  meta: PaginationMeta;
  onPage: (page: number) => void;
  disabled?: boolean;
}) {
  if (meta.totalPages <= 1) return null;
  return (
    <nav
      aria-label="Results pages"
      className="flex flex-wrap items-center justify-between gap-3 pt-4 text-sm text-slate-500"
    >
      <span>
        Page {meta.page} of {meta.totalPages} · {meta.totalItems} items
      </span>
      <div className="flex gap-2">
        <Button
          disabled={disabled || meta.page <= 1}
          variant="secondary"
          size="sm"
          onClick={() => onPage(meta.page - 1)}
        >
          Previous
        </Button>
        <Button
          disabled={disabled || meta.page >= meta.totalPages}
          variant="secondary"
          size="sm"
          onClick={() => onPage(meta.page + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
