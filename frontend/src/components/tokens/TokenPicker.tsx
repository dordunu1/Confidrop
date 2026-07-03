import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

type MenuPosition = {
  top: number;
  left: number;
  width: number;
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
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition>({ top: 0, left: 0, width: 200 });

  const label = value
    ? mode === 'confidential'
      ? shieldedLabel(value)
      : unshieldedLabel(value)
    : placeholder;

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const width = Math.max(rect.width, compact ? 168 : 188);

    setMenuPos({
      top: rect.bottom + 6,
      left: rect.right - width,
      width,
    });
  }, [compact]);

  useEffect(() => {
    if (!open) return;

    updateMenuPosition();

    const onLayoutChange = () => updateMenuPosition();
    window.addEventListener('resize', onLayoutChange);
    window.addEventListener('scroll', onLayoutChange, true);

    return () => {
      window.removeEventListener('resize', onLayoutChange);
      window.removeEventListener('scroll', onLayoutChange, true);
    };
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;

    const close = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <div className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        className="confidrop-token-trigger w-full"
        onClick={() => {
          setOpen((current) => {
            const next = !current;
            if (next) updateMenuPosition();
            return next;
          });
        }}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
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
        <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 opacity-60', open && 'rotate-180')} />
      </button>

      {open
        ? createPortal(
            <div
              ref={menuRef}
              role="listbox"
              className="confidrop-token-menu confidrop-token-menu--portal"
              style={{
                top: menuPos.top,
                left: menuPos.left,
                width: menuPos.width,
              }}
            >
              {pairs.map((p) => {
                const rowLabel = mode === 'confidential' ? shieldedLabel(p) : unshieldedLabel(p);
                const active = value?.confidential === p.confidential;
                return (
                  <button
                    key={p.confidential}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={cn(
                      'confidrop-token-option',
                      active && 'confidrop-token-option--active',
                    )}
                    onClick={() => {
                      onChange(p);
                      setOpen(false);
                    }}
                  >
                    <TokenAvatar
                      label={rowLabel}
                      shielded={mode === 'confidential'}
                      iconSlug={iconSlugForPair(p)}
                      size="xs"
                    />
                    <span className="truncate font-medium text-[var(--color-text-primary)]">{rowLabel}</span>
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
