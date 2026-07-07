import type { ReactNode } from 'react';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import { cn } from '@/lib/utils';

export type ClaimTimelineStep = {
  step: number;
  title: string;
  subtitle: string;
  done?: boolean;
  active?: boolean;
};

export function ClaimFlowTokenHeader({
  symbol,
  subtitle,
  iconSymbol,
  badge,
}: {
  symbol: string;
  subtitle: string;
  iconSymbol?: string;
  badge?: ReactNode;
}) {
  const slugSource = iconSymbol ?? symbol;
  return (
    <div className="claim-flow-workspace__header">
      <TokenAvatar
        label={symbol}
        shielded
        iconSlug={iconSlugFromSymbol(slugSource)}
        size="md"
      />
      <div className="claim-flow-workspace__header-copy">
        <div className="claim-flow-workspace__header-row">
          <h3 className="claim-flow-workspace__token-name">{symbol}</h3>
          {badge}
        </div>
        <p className="claim-flow-workspace__token-sub">{subtitle}</p>
      </div>
    </div>
  );
}

export function ClaimFlowTimeline({ steps }: { steps: ClaimTimelineStep[] }) {
  return (
    <nav className="claim-flow-timeline" aria-label="Claim progress">
      <ol className="claim-flow-timeline__list">
        {steps.map((s, index) => {
          const isLast = index === steps.length - 1;
          return (
            <li
              key={s.step}
              className={cn(
                'claim-flow-timeline__item',
                s.done && 'claim-flow-timeline__item--done',
                s.active && 'claim-flow-timeline__item--active',
                !s.done && !s.active && 'claim-flow-timeline__item--muted',
              )}
            >
              <div className="claim-flow-timeline__rail">
                <div className="claim-flow-timeline__marker" aria-hidden>
                  {s.done ? '✓' : s.step}
                </div>
                {!isLast ? <div className="claim-flow-timeline__line" aria-hidden /> : null}
              </div>
              <div className="claim-flow-timeline__body">
                <p className="claim-flow-timeline__title">{s.title}</p>
                <p className="claim-flow-timeline__subtitle">{s.subtitle}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function ClaimFlowLayout({
  steps,
  header,
  summaryTitle,
  summary,
  action,
  className,
}: {
  steps: ClaimTimelineStep[];
  header?: ReactNode;
  summaryTitle: string;
  summary: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('claim-flow-layout', className)}>
      <aside className="claim-flow-layout__aside">
        <ClaimFlowTimeline steps={steps} />
      </aside>
      <div className="claim-flow-workspace">
        {header}
        <div className="claim-flow-workspace__body">
          <section className="claim-flow-workspace__details">
            <h2 className="claim-flow-workspace__section-title">{summaryTitle}</h2>
            <div className="claim-flow-workspace__summary">{summary}</div>
          </section>
          {action ? <section className="claim-flow-workspace__action">{action}</section> : null}
        </div>
      </div>
    </div>
  );
}
