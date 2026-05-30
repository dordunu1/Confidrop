import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Props = {
  label: string;
  amount: ReactNode;
  tokenPicker: ReactNode;
  footer?: ReactNode;
  className?: string;
};

export function SwapFlowPanel({ label, amount, tokenPicker, footer, className }: Props) {
  return (
    <div className={cn('flex min-h-[8.75rem] flex-col p-5 sm:p-6', className)}>
      <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-tertiary)]">
        {label}
      </p>
      <div className="mt-4 grid flex-1 grid-cols-1 content-center gap-4 sm:grid-cols-[minmax(0,1fr)_13.5rem] sm:items-center">
        <div className="min-w-0">{amount}</div>
        <div className="w-full min-w-0 sm:justify-self-end">{tokenPicker}</div>
      </div>
      <div className="mt-3 min-h-[2.5rem] text-xs text-[var(--color-text-tertiary)]">
        {footer ?? '\u00a0'}
      </div>
    </div>
  );
}
