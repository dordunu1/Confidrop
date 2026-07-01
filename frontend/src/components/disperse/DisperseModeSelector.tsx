import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { DisperseMode } from '@/lib/disperseModes';
import {
  DISPERSE_MODE_OPTIONS,
  getDisperseModeMeta,
  policyBatchCapExceededMessage,
} from '@/lib/disperseModes';
import { InfoPopover } from '@/components/ui/InfoPopover';
import { DisperseModeInfoContent } from '@/components/disperse/DisperseModeInfoContent';
import { cn } from '@/lib/utils';

type Props = {
  value: DisperseMode;
  recipientCount: number;
  onChange: (mode: DisperseMode) => void;
  className?: string;
};

export function DisperseModeSelector({ value, recipientCount, onChange, className }: Props) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const active = getDisperseModeMeta(value);
  const capMessage = policyBatchCapExceededMessage(value, recipientCount);

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div className={cn('disperse-mode-selector', className)}>
      <span className="disperse-mode-selector__label">Disperse mode</span>

      <div className="disperse-mode-selector__aside">
        <div className="disperse-mode-selector__control" ref={rootRef}>
          <button
            type="button"
            className="disperse-mode-selector__trigger"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={listboxId}
            onClick={() => setOpen((o) => !o)}
          >
            <span className="disperse-mode-selector__trigger-text">
              <span className="disperse-mode-selector__trigger-title">{active.title}</span>
              <span className="disperse-mode-selector__trigger-cap">Up to {active.batchCap}</span>
            </span>
            <ChevronDown
              className={cn(
                'disperse-mode-selector__chevron',
                open && 'disperse-mode-selector__chevron--open',
              )}
              aria-hidden
            />
          </button>

          {open ? (
            <ul id={listboxId} className="disperse-mode-selector__menu" role="listbox">
              {DISPERSE_MODE_OPTIONS.map((mode) => {
                const selected = mode.id === value;
                const over = recipientCount > mode.batchCap;
                return (
                  <li key={mode.id} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={cn(
                        'disperse-mode-selector__option',
                        selected && 'disperse-mode-selector__option--active',
                        over && !selected && 'disperse-mode-selector__option--warn',
                      )}
                      onClick={() => {
                        onChange(mode.id);
                        setOpen(false);
                      }}
                    >
                      <span className="disperse-mode-selector__option-copy">
                        <span className="disperse-mode-selector__option-title">{mode.title}</span>
                        <span className="disperse-mode-selector__option-cap">
                          Up to {mode.batchCap} recipients
                        </span>
                      </span>
                      {selected ? (
                        <Check className="disperse-mode-selector__check" strokeWidth={2.5} aria-hidden />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        <InfoPopover label={`About ${active.title}`} align="end" className="disperse-mode-selector__info">
          <DisperseModeInfoContent mode={value} recipientCount={recipientCount} />
        </InfoPopover>
      </div>

      {capMessage ? <p className="disperse-mode-selector__warning">{capMessage}</p> : null}
    </div>
  );
}
