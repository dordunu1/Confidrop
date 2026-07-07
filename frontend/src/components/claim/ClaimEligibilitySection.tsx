import type { ReactNode } from 'react';

export function ClaimEligibilitySection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="claim-eligibility-section">
      <header className="claim-eligibility-section__header">
        <h2 className="claim-eligibility-section__title">{title}</h2>
        <p className="claim-eligibility-section__description">{description}</p>
      </header>
      {children}
    </section>
  );
}
