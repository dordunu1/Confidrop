import React from 'react';
import { cn } from '@/lib/utils';

type Props = React.InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string };

export function Input({ label, hint, className, id, ...props }: Props) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      {label ? (
        <span className="font-medium text-[var(--color-text-secondary)]">{label}</span>
      ) : null}
      <input
        id={inputId}
        className={cn(
          'w-full border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-2.5 text-[var(--color-text-primary)] outline-none focus:ring-2 focus:ring-[var(--color-primary)]',
          className,
        )}
        {...props}
      />
      {hint ? <span className="text-xs text-[var(--color-text-tertiary)]">{hint}</span> : null}
    </label>
  );
}
