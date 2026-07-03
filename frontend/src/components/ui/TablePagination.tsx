import { Button } from '@/components/ui/Button';

const DEFAULT_PAGE_SIZE = 10;

type TablePaginationProps = {
  page: number;
  totalItems: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
};

export function paginateSlice<T>(items: T[], page: number, pageSize = DEFAULT_PAGE_SIZE): T[] {
  const start = (page - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

export function totalPagesFor(count: number, pageSize = DEFAULT_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(count / pageSize));
}

export function TablePagination({
  page,
  totalItems,
  pageSize = DEFAULT_PAGE_SIZE,
  onPageChange,
}: TablePaginationProps) {
  const totalPages = totalPagesFor(totalItems, pageSize);

  if (totalItems <= pageSize) {
    return null;
  }

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalItems);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-light)] px-5 py-3 table-pagination-bar">
      <p className="text-sm text-[var(--color-text-secondary)]">
        Showing {from}–{to} of {totalItems}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <span className="min-w-[5.5rem] text-center text-sm tabular-nums text-[var(--color-text-secondary)]">
          Page {page} of {totalPages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

export { DEFAULT_PAGE_SIZE as HISTORY_PAGE_SIZE };
