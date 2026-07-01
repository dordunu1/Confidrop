import type { DisperseMode } from '@/lib/disperseModes';
import { getDisperseModeMeta } from '@/lib/disperseModes';
import { cn } from '@/lib/utils';

type Props = {
  mode: DisperseMode;
  recipientCount: number;
};

function protocolFeeLabel(mode: DisperseMode): string {
  if (mode === 'wallet-token-fee') return 'Confidential token (percentage of payout)';
  return 'Sepolia ETH (per recipient)';
}

export function DisperseModeInfoContent({ mode, recipientCount }: Props) {
  const active = getDisperseModeMeta(mode);
  const overCap = recipientCount > active.batchCap;

  return (
    <div className="info-popover__article">
      <p className="info-popover__title">{active.title}</p>
      <p className="info-popover__lead">{active.summary}</p>

      <dl className="info-popover__facts">
        <div>
          <dt>Recipients per transaction</dt>
          <dd className={cn(overCap && 'text-[var(--color-error)]')}>
            Up to {active.batchCap}
            {recipientCount > 0 ? ` (you have ${recipientCount})` : ''}
          </dd>
        </div>
        <div>
          <dt>Protocol fee</dt>
          <dd>{protocolFeeLabel(mode)}</dd>
        </div>
      </dl>

      <p className="info-popover__section">How it works</p>
      <ul className="info-popover__list">
        {active.howItWorks.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <p className="info-popover__footer">
        <span className="font-semibold text-[var(--color-text-secondary)]">Before you disperse: </span>
        {active.setupNote}
      </p>
      <p className="info-popover__footer">
        <span className="font-semibold text-[var(--color-text-secondary)]">Fees: </span>
        {active.feeNote}
      </p>
    </div>
  );
}
