import type { ReactNode } from 'react';
import { StepCard } from '@/components/ui/StepCard';
import { cn } from '@/lib/utils';

export type WizardStepDef = {
  id: string;
  title: string;
  subtitle: string;
};

type Props = {
  steps: WizardStepDef[];
  currentId: string;
  completedIds: Set<string>;
  onStepClick?: (id: string) => void;
};

export function WizardStepGrid({ steps, currentId, completedIds, onStepClick }: Props) {
  const xlCols =
    steps.length >= 6
      ? 'xl:grid-cols-6'
      : steps.length === 5
        ? 'xl:grid-cols-5'
        : steps.length === 4
          ? 'xl:grid-cols-4'
          : 'xl:grid-cols-3';

  return (
    <div className={cn('mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3', xlCols)}>
      {steps.map((s, i) => (
        <StepCard
          key={s.id}
          step={i + 1}
          title={s.title}
          subtitle={s.subtitle}
          done={completedIds.has(s.id)}
          active={s.id === currentId}
          onClick={
            onStepClick && (completedIds.has(s.id) || s.id === currentId)
              ? () => onStepClick(s.id)
              : undefined
          }
        />
      ))}
    </div>
  );
}

export function WizardSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="confidrop-section">
      <h2 className="text-lg font-semibold">{title}</h2>
      {description ? (
        <p className="mt-3 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {description}
        </p>
      ) : null}
      <div className="mt-7 flex w-full flex-col items-start gap-7">{children}</div>
    </section>
  );
}
