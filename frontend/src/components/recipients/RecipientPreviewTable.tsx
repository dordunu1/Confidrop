import { useMemo, useState } from 'react';
import { cn, shortenAddress } from '@/lib/utils';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import type { RecipientPreviewFilter, RecipientPreviewRow } from '@/lib/recipients';
import { paginateSlice, totalPagesFor } from '@/components/ui/TablePagination';

const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

type Props = {
  rows: RecipientPreviewRow[];
  decimals: number;
  eyebrow?: string;
  readyFilterLabel?: string;
};

function statusTone(status: RecipientPreviewRow['status']): string {
  switch (status) {
    case 'ready':
      return 'recipient-preview__status--ready';
    case 'error':
      return 'recipient-preview__status--error';
    case 'issued':
      return 'recipient-preview__status--issued';
  }
}

export function RecipientPreviewTable({
  rows,
  decimals,
  eyebrow = 'Recipients preview',
  readyFilterLabel = 'Ready',
}: Props) {
  const [filter, setFilter] = useState<RecipientPreviewFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);

  const counts = useMemo(
    () => ({
      ready: rows.filter((r) => r.status === 'ready').length,
      error: rows.filter((r) => r.status === 'error').length,
      issued: rows.filter((r) => r.status === 'issued').length,
      all: rows.length,
    }),
    [rows],
  );

  const filtered = useMemo(() => {
    if (filter === 'all') return rows;
    return rows.filter((r) => r.status === filter);
  }, [rows, filter]);

  const paged = useMemo(() => paginateSlice(filtered, page, pageSize), [filtered, page, pageSize]);

  const totalPages = totalPagesFor(filtered.length, pageSize);
  const from = filtered.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, filtered.length);

  const setFilterAndReset = (next: RecipientPreviewFilter) => {
    setFilter(next);
    setPage(1);
  };

  const filters: Array<{ id: RecipientPreviewFilter; label: string; count: number }> = [
    { id: 'ready', label: readyFilterLabel, count: counts.ready },
    { id: 'error', label: 'Errors', count: counts.error },
    ...(counts.issued > 0
      ? [{ id: 'issued' as const, label: 'Already issued', count: counts.issued }]
      : []),
    { id: 'all', label: 'All', count: counts.all },
  ];

  if (rows.length === 0) return null;

  return (
    <section className="recipient-preview" aria-label={eyebrow}>
      <div className="recipient-preview__toolbar">
        <p className="recipient-preview__eyebrow">{eyebrow}</p>
        <div className="recipient-preview__toolbar-right">
          <div className="confidrop-segment-group recipient-preview__filters" role="tablist">
            {filters.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                className={cn(
                  'confidrop-segment recipient-preview__filter',
                  filter === tab.id && 'confidrop-segment--active',
                )}
                onClick={() => setFilterAndReset(tab.id)}
              >
                {tab.label}
                <span className="recipient-preview__filter-count">{tab.count}</span>
              </button>
            ))}
          </div>
          <label className="recipient-preview__page-size">
            <span className="sr-only">Rows per page</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size} / page
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="confidrop-table-wrap recipient-preview__table-wrap">
        <table className="recipient-preview__table">
          <thead>
            <tr>
              <th>Line</th>
              <th>Recipient</th>
              <th>Amount</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {paged.map((row) => (
              <tr key={`${row.line}-${row.address ?? row.amountLabel}`}>
                <td className="recipient-preview__line">{row.line}</td>
                <td className="recipient-preview__address" title={row.address}>
                  {row.address ? shortenAddress(row.address, 6, 4) : '—'}
                </td>
                <td className="recipient-preview__amount">
                  {row.amount != null
                    ? formatBalanceDisplay(row.amount, decimals)
                    : row.amountLabel || '—'}
                </td>
                <td>
                  <span className={cn('recipient-preview__status', statusTone(row.status))}>
                    {row.message}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="recipient-preview__footer">
        <p className="recipient-preview__range">
          {filtered.length === 0 ? '0 rows' : `${from}–${to} of ${filtered.length}`}
        </p>
        {filtered.length > pageSize ? (
          <div className="recipient-preview__pager">
            <button
              type="button"
              className="recipient-preview__pager-btn"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              aria-label="Previous page"
            >
              ‹
            </button>
            <span className="recipient-preview__pager-label">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              className="recipient-preview__pager-btn"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              aria-label="Next page"
            >
              ›
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
