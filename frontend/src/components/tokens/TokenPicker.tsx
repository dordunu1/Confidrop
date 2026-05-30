import { useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import type { RegistryPairRow } from '@/lib/registryConfig';
import { shieldedLabel, unshieldedLabel } from '@/lib/tokenLabels';
import { iconSlugForPair } from '@/lib/tokenIcons';
import { cn } from '@/lib/utils';
import { TokenAvatar } from './TokenAvatar';

type Props = {
  pairs: RegistryPairRow[];
  value: RegistryPairRow | null;
  onChange: (pair: RegistryPairRow) => void;
  mode: 'underlying' | 'confidential';
  placeholder?: string;
  className?: string;
  compact?: boolean;
};

export function TokenPicker({
  pairs,
  value,
  onChange,
  mode,
  placeholder = 'Select token',
  className,
  compact,
}: Props) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const close = (e: MouseEvent) => {
      if (!el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  const label = value
    ? mode === 'confidential'
      ? shieldedLabel(value)
      : unshieldedLabel(value)
    : placeholder;

  return (
    <details ref={ref} className={cn('relative', className)}>
      <summary
        className={cn(
          'flex cursor-pointer list-none items-center justify-between gap-1.5 border border-[var(--color-border-light)] bg-[var(--color-bg-white)] font-semibold text-[var(--color-text-secondary)] [&::-webkit-details-marker]:hidden',
          compact ? 'px-2.5 py-2 text-xs' : 'gap-2 px-3 py-2.5 text-sm',
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {value ? (
            <TokenAvatar
              label={label}
              shielded={mode === 'confidential'}
              iconSlug={iconSlugForPair(value)}
              size="sm"
            />
          ) : null}
          <span className="truncate text-[var(--color-text-primary)]">{label}</span>
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
      </summary>
      <div className="absolute right-0 z-30 mt-1 max-h-72 w-full min-w-full overflow-auto border border-[var(--color-border-light)] bg-[var(--color-bg-white)] py-1 shadow-lg sm:min-w-[240px]">
        {pairs.map((p) => {
          const rowLabel = mode === 'confidential' ? shieldedLabel(p) : unshieldedLabel(p);
          const active = value?.confidential === p.confidential;
          return (
            <button
              key={p.confidential}
              type="button"
              className={cn(
                'flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-[var(--color-bg-light)]',
                active && 'bg-[var(--color-bg-light)]',
              )}
              onClick={() => {
                onChange(p);
                if (ref.current) ref.current.open = false;
              }}
            >
              <TokenAvatar
                label={rowLabel}
                shielded={mode === 'confidential'}
                iconSlug={iconSlugForPair(p)}
              />
              <span className="font-medium text-[var(--color-text-primary)]">{rowLabel}</span>
            </button>
          );
        })}
      </div>
    </details>
  );
}
