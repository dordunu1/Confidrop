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
        'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary' && 'btn-butter',
        variant === 'secondary' && 'btn-glass-secondary',
        variant === 'ghost' && 'btn-ghost-minimal',
        size === 'sm' && 'btn-sm',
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
