import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('animate-pulse bg-[var(--color-bg-light)]', className)}
      aria-hidden
    />
  );
}

/** Generic loading placeholder for claim / campaign lookup. */
export function ClaimLookupSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading allocation">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-3 w-full max-w-lg" />
      <Skeleton className="h-3 w-2/3 max-w-xs" />
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-[4.5rem]" />
        <Skeleton className="h-[4.5rem]" />
        <Skeleton className="h-[4.5rem]" />
      </div>
    </div>
  );
}
