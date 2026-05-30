import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Props = {
  top: ReactNode;
  bottom: ReactNode;
  dividerIcon: ReactNode;
  className?: string;
};

export function SwapFlowCard({ top, bottom, dividerIcon, className }: Props) {
  return (
    <div
      className={cn(
        'border border-[var(--color-border-light)] bg-[var(--color-bg-white)]',
        className,
      )}
    >
      {top}
      <div className="relative border-t border-[var(--color-border-light)]">
        <div
          className="absolute left-1/2 top-0 z-10 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center border border-[var(--color-border-light)] bg-[var(--color-bg-white)]"
          aria-hidden
        >
          {dividerIcon}
        </div>
        {bottom}
      </div>
    </div>
  );
}
