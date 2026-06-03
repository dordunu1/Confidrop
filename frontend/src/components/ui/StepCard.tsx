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
        'confidrop-surface p-4 text-left',
        onClick && 'cursor-pointer hover:border-[var(--gold-border)]',
        done
          ? 'confidrop-surface--done'
          : active
            ? 'confidrop-surface--active'
            : 'confidrop-surface--muted',
      )}
    >
      <div className="confidrop-step-num">{done ? '✓' : step}</div>
      <div className="mt-3 text-sm font-semibold">{title}</div>
      <div className="text-xs text-[var(--color-text-tertiary)]">{subtitle}</div>
    </Tag>
  );
}
