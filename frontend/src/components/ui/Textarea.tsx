import React from 'react';
import { cn } from '@/lib/utils';

type Props = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; hint?: string };

export function Textarea({ label, hint, className, id, ...props }: Props) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      {label ? (
        <span className="font-medium text-[var(--color-text-secondary)]">{label}</span>
      ) : null}
      <textarea
        id={inputId}
        className={cn(
          'confidrop-textarea',
          className,
        )}
        {...props}
      />
      {hint ? <span className="text-xs text-[var(--color-text-tertiary)]">{hint}</span> : null}
    </label>
  );
}
