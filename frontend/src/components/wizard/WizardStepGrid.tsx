import type { ReactNode } from 'react';
import { StepCard } from '@/components/ui/StepCard';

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
  return (
    <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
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
    <section className="mt-8 border border-[var(--color-border-light)] bg-[var(--color-bg-white)] p-5 sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {description ? (
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {description}
        </p>
      ) : null}
      <div className="mt-5">{children}</div>
    </section>
  );
}
