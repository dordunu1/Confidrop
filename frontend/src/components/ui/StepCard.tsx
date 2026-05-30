import { cn } from '@/lib/utils';

type Props = {
  step: number;
  title: string;
  subtitle: string;
  done?: boolean;
  active?: boolean;
  onClick?: () => void;
};

export function StepCard({ step, title, subtitle, done, active, onClick }: Props) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'border p-4 text-left transition-colors',
        onClick && 'cursor-pointer hover:border-[var(--color-text-tertiary)]',
        done
          ? 'border-[var(--color-success)] bg-[var(--color-bg-white)]'
          : active
            ? 'border-[var(--color-text-primary)] bg-[var(--color-bg-white)]'
            : 'border-[var(--color-border-light)] opacity-60',
      )}
    >
      <div className="flex h-8 w-8 items-center justify-center border border-[var(--color-border-light)] text-sm font-bold">
        {done ? '✓' : step}
      </div>
      <div className="mt-3 text-sm font-semibold">{title}</div>
      <div className="text-xs text-[var(--color-text-tertiary)]">{subtitle}</div>
    </Tag>
  );
}
