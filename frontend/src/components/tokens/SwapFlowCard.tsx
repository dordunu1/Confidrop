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
        'glass-card overflow-visible rounded-[var(--r)]',
        className,
      )}
    >
      {top}
      <div className="relative border-t border-[var(--glass-ring)]">
        <div
          className="confidrop-btn-icon absolute left-1/2 top-0 z-10 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full"
          aria-hidden
        >
          {dividerIcon}
        </div>
        {bottom}
      </div>
    </div>
  );
}
