import type { ReactNode } from 'react';
import { Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type StatusCheckItem = {
  id: string;
  label: string;
  value?: boolean | null;
  /** When true, `value === true` counts as failure (e.g. already claimed). */
  invert?: boolean;
  passLabel?: string;
  failLabel?: string;
  pendingLabel?: string;
  /** Non-boolean row (e.g. fee amount). */
  detail?: string;
};

type ItemState = 'pending' | 'pass' | 'fail' | 'info';

function itemState(item: StatusCheckItem): ItemState {
  if (item.detail !== undefined) {
    if (!item.detail || item.detail === 'Checking…') return 'pending';
    return 'info';
  }
  if (item.value === undefined || item.value === null) {
    return 'pending';
  }
  const ok = item.invert ? !item.value : item.value;
  return ok ? 'pass' : 'fail';
}

function stateLabel(item: StatusCheckItem, state: ItemState): string {
  if (item.detail !== undefined && state !== 'pending') {
    return item.detail;
  }
  if (item.detail !== undefined && state === 'pending') {
    return item.pendingLabel ?? 'Checking…';
  }
  if (state === 'pending') {
    return item.pendingLabel ?? 'Checking…';
  }
  if (state === 'pass') {
    return item.passLabel ?? 'OK';
  }
  return item.failLabel ?? 'Failed';
}

function StatusCheckCard({ item }: { item: StatusCheckItem }) {
  const state = itemState(item);

  return (
    <div
      className={cn(
        'flex flex-col gap-2 border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-3',
        state === 'fail' && 'border-[var(--color-error)]/40',
      )}
    >
      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
        {item.label}
      </span>
      <div className="flex items-center gap-2">
        {state === 'pending' ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--color-text-tertiary)]" aria-hidden />
        ) : state === 'fail' ? (
          <X className="h-4 w-4 shrink-0 text-[var(--color-error)]" strokeWidth={2.5} aria-hidden />
        ) : null}
        <span
          className={cn(
            'text-sm font-semibold',
            state === 'fail' ? 'text-[var(--color-error)]' : 'text-[var(--color-text-primary)]',
          )}
        >
          {stateLabel(item, state)}
        </span>
      </div>
    </div>
  );
}

type Props = {
  items: StatusCheckItem[];
  className?: string;
  children?: ReactNode;
};

export function StatusCheckPanel({ items, className, children }: Props) {
  return (
    <div className={className}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <StatusCheckCard key={item.id} item={item} />
        ))}
      </div>
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  );
}
