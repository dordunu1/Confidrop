import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Props = {
  top: ReactNode;
  bottom: ReactNode;
  dividerIcon: ReactNode;
  className?: string;
};

/** Stacked panels with gap + centered divider (matches ERC7984 bounty flow). */
export function SwapFlowCard({ top, bottom, dividerIcon, className }: Props) {
  return (
    <div className={cn('swap-flow-card relative isolate flex flex-col gap-3 overflow-visible', className)}>
      <div className="flow-panel flow-panel--top">{top}</div>
      <div
        className="flow-divider-badge absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        aria-hidden
      >
        {dividerIcon}
      </div>
      <div className="flow-panel flow-panel--bottom">{bottom}</div>
    </div>
  );
}
