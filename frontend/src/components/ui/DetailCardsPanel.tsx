import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type DetailCardItem = {
  id: string;
  label: string;
  value: ReactNode;
  mono?: boolean;
};

function DetailCard({ item }: { item: DetailCardItem }) {
  return (
    <div className="flex flex-col gap-2 border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-3">
      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
        {item.label}
      </span>
      <div
        className={cn(
          'text-sm font-medium leading-snug text-[var(--color-text-primary)]',
          item.mono && 'font-mono text-xs break-all',
        )}
      >
        {item.value}
      </div>
    </div>
  );
}

type Props = {
  items: DetailCardItem[];
  className?: string;
};

export function DetailCardsPanel({ items, className }: Props) {
  return (
    <div className={cn('grid gap-3 sm:grid-cols-2 lg:grid-cols-3', className)}>
      {items.map((item) => (
        <DetailCard key={item.id} item={item} />
      ))}
    </div>
  );
}
