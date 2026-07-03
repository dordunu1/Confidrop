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

/** Loading placeholder shaped like the public observer feed. */
export function ObserverPageSkeleton() {
  return (
    <div className="observer-page-skeleton" aria-busy="true" aria-label="Loading observer feed">
      <div className="admin-history-stats observer-page-stats">
        {[0, 1, 2].map((i) => (
          <div key={i}>
            <Skeleton className="skeleton-line skeleton-line--sm h-3 w-[5.5rem]" />
            <Skeleton className="skeleton-line mt-3 h-8 w-[3.25rem]" />
            {i === 2 ? <Skeleton className="skeleton-line mt-2 h-3 w-[7rem]" /> : null}
          </div>
        ))}
      </div>

      <section className="observer-campaigns-section">
        <div className="observer-section__header">
          <Skeleton className="skeleton-line h-5 w-28" />
          <Skeleton className="skeleton-line mt-2 h-3.5 w-full max-w-md" />
        </div>
        <div className="observer-campaigns-toolbar observer-campaigns-toolbar--skeleton">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="skeleton-line h-8 w-24 shrink-0 rounded-full" />
          ))}
        </div>
        <div className="observer-campaigns-panel">
          <div className="observer-campaigns-grid">
            {[0, 1, 2].map((i) => (
              <div key={i} className="observer-campaign-card observer-campaign-card--skeleton">
                <div className="observer-campaign-card__head">
                  <Skeleton className="skeleton-line h-8 w-8 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="skeleton-line h-4 w-[70%]" />
                    <Skeleton className="skeleton-line h-3 w-[55%]" />
                  </div>
                  <Skeleton className="skeleton-line h-6 w-14 shrink-0 rounded-full" />
                </div>
                <div className="observer-campaign-card__meta">
                  <Skeleton className="skeleton-line h-3 w-24" />
                  <Skeleton className="skeleton-line h-3 w-20" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="observer-feed-section">
        <div className="observer-section__header">
          <Skeleton className="skeleton-line h-5 w-36" />
          <Skeleton className="skeleton-line mt-2 h-3.5 w-full max-w-lg" />
        </div>
        <div className="observer-feed-table admin-history-table">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="observer-feed-table__row observer-feed-table__row--skeleton">
              <Skeleton className="skeleton-line h-4 w-[8.5rem]" />
              <Skeleton className="skeleton-line h-6 w-16 rounded-full" />
              <Skeleton className="skeleton-line h-4 w-20" />
              <Skeleton className="skeleton-line h-8 w-full max-w-[11rem]" />
              <Skeleton className="skeleton-line h-3.5 w-32" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
