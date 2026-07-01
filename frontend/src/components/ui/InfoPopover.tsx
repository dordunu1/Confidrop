import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = {
  /** Accessible name for the trigger button. */
  label: string;
  children: ReactNode;
  className?: string;
  align?: 'start' | 'end';
};

export function InfoPopover({ label, children, className, align = 'start' }: Props) {
  const popoverId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [pinned, setPinned] = useState(false);

  const show = () => setVisible(true);
  const hide = () => {
    if (!pinned) setVisible(false);
  };

  useEffect(() => {
    if (!pinned) return;
    const onDoc = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setPinned(false);
        setVisible(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [pinned]);

  return (
    <div
      ref={rootRef}
      className={cn('info-popover', className)}
      onMouseEnter={show}
      onMouseLeave={hide}
    >
      <button
        type="button"
        className="info-popover__trigger"
        aria-label={label}
        aria-expanded={visible}
        aria-controls={popoverId}
        onClick={() => {
          if (pinned) {
            setPinned(false);
            setVisible(false);
            return;
          }
          setPinned(true);
          setVisible(true);
        }}
      >
        <Info className="h-4 w-4" strokeWidth={2} aria-hidden />
      </button>
      {visible ? (
        <div
          id={popoverId}
          role="tooltip"
          className={cn(
            'info-popover__content',
            align === 'end' && 'info-popover__content--end',
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
