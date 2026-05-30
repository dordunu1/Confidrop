import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md';
  loading?: boolean;
  loadingText?: React.ReactNode;
};

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  loading,
  loadingText,
  disabled,
  children,
  ...props
}: Props) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm',
        variant === 'primary' &&
          'bg-[var(--color-primary)] text-[var(--color-text-on-primary)] hover:opacity-90',
        variant === 'secondary' &&
          'border border-[var(--color-border-light)] bg-[var(--color-bg-white)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-light)]',
        variant === 'ghost' && 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
          <span className="whitespace-nowrap">{loadingText ?? children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
