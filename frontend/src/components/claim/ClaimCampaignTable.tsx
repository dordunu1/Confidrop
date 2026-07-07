import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, CheckmarkCircle02Icon } from '@hugeicons/core-free-icons';
import { shortenAddress } from '@/lib/utils';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';

export type ClaimCampaignTableRow = {
  id: string;
  campaignId: string;
  tokenSymbol?: string;
  claimedCount?: number;
  recipientCount?: number;
  memberName?: string;
  memberRole?: string;
  vestingId?: string;
  onSelect: () => void;
};

function ClaimProgressBar({
  claimedCount,
  recipientCount,
}: {
  claimedCount: number;
  recipientCount: number;
}) {
  if (recipientCount <= 0) {
    return <span className="claim-eligibility-row__meta-muted">Claim data unavailable</span>;
  }

  const pct = Math.min(100, Math.round((claimedCount / recipientCount) * 100));

  return (
    <div className="claim-progress">
      <div className="claim-progress__track" aria-hidden>
        <div className="claim-progress__fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="claim-progress__label">
        <span className="claim-progress__count">
          {claimedCount} of {recipientCount} claimed
        </span>
        <span className="claim-progress__pct">{pct}%</span>
      </p>
    </div>
  );
}

function ClaimEligibilityRow({
  row,
  variant,
}: {
  row: ClaimCampaignTableRow;
  variant: 'airdrop' | 'vesting';
}) {
  const title =
    variant === 'vesting' && row.memberName?.trim()
      ? row.memberName.trim()
      : row.tokenSymbol ?? shortenAddress(row.campaignId, 8, 6);

  const subtitle =
    variant === 'vesting'
      ? [
          row.memberRole?.trim(),
          row.vestingId ? `ID ${shortenAddress(row.vestingId, 8, 6)}` : null,
          shortenAddress(row.campaignId, 8, 6),
        ]
          .filter(Boolean)
          .join(' · ')
      : shortenAddress(row.campaignId, 10, 8);

  const showProgress =
    variant === 'airdrop' &&
    row.recipientCount != null &&
    row.recipientCount > 0 &&
    row.claimedCount != null;

  return (
    <li>
      <button type="button" className="claim-eligibility-row" onClick={row.onSelect}>
        <div className="claim-eligibility-row__main">
          {row.tokenSymbol ? (
            <TokenAvatar
              label={row.tokenSymbol}
              shielded
              iconSlug={iconSlugFromSymbol(row.tokenSymbol)}
              size="md"
            />
          ) : (
            <div className="claim-eligibility-row__avatar-fallback" aria-hidden>
              ?
            </div>
          )}
          <div className="claim-eligibility-row__copy">
            <div className="claim-eligibility-row__title-row">
              <p className="claim-eligibility-row__title">{title}</p>
              <span className="claim-eligible-badge claim-eligible-badge--compact">
                <HugeiconsIcon
                  icon={CheckmarkCircle02Icon}
                  size={16}
                  className="claim-eligible-badge__icon"
                />
                Eligible
              </span>
            </div>
            <p className="claim-eligibility-row__subtitle" title={row.campaignId}>
              {subtitle}
            </p>
            {showProgress ? (
              <ClaimProgressBar
                claimedCount={row.claimedCount ?? 0}
                recipientCount={row.recipientCount ?? 0}
              />
            ) : variant === 'vesting' ? (
              <p className="claim-eligibility-row__meta-muted">
                Confidential vesting schedule — reveal to see claimable amount
              </p>
            ) : null}
          </div>
        </div>
        <span className="claim-eligibility-row__cta" aria-hidden>
          <span className="claim-eligibility-row__cta-label">Claim</span>
          <HugeiconsIcon icon={ArrowRight01Icon} size={18} />
        </span>
      </button>
    </li>
  );
}

export function ClaimCampaignTable({
  rows,
  variant = 'airdrop',
}: {
  rows: ClaimCampaignTableRow[];
  variant?: 'airdrop' | 'vesting';
}) {
  if (rows.length === 0) return null;

  return (
    <ul className="claim-eligibility-list" aria-label={variant === 'airdrop' ? 'Your airdrops' : 'Your vesting schedules'}>
      {rows.map((row) => (
        <ClaimEligibilityRow key={row.id} row={row} variant={variant} />
      ))}
    </ul>
  );
}
