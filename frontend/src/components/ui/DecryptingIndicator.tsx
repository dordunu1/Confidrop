import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

const MAX_DOTS = 5;
const DOT_INTERVAL_MS = 420;

type Props = {
  label?: string;
  className?: string;
  /** Larger type for balance readouts (e.g. unshield footer). */
  size?: 'sm' | 'md';
};

export function DecryptingIndicator({
  label = 'Decrypting',
  className,
  size = 'sm',
}: Props) {
  const [dotCount, setDotCount] = useState(1);

  useEffect(() => {
    const id = window.setInterval(() => {
      setDotCount((current) => (current >= MAX_DOTS ? 1 : current + 1));
    }, DOT_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);

  const dots = '.'.repeat(dotCount);

  return (
    <span
      className={cn(
        'decrypting-indicator inline-flex items-baseline font-medium text-[var(--color-text-secondary)]',
        size === 'md' && 'text-base',
        size === 'sm' && 'text-sm',
        className,
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span>{label}</span>
      <span className="decrypting-indicator__dots" aria-hidden="true">
        {dots}
      </span>
    </span>
  );
}
