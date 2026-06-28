import { HugeiconsIcon } from '@hugeicons/react';
import { CheckmarkCircle02Icon } from '@hugeicons/core-free-icons';
import { shortenAddress } from '@/lib/utils';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';

export const CLAIM_TABLE_CLASS =
  'claim-campaign-table w-full border-collapse text-left text-sm';
export const CLAIM_TH_CLASS = 'px-5 py-3.5 font-semibold';
export const CLAIM_TD_CLASS = 'px-5 py-3.5 align-middle';

export type ClaimCampaignTableRow = {
  id: string;
  campaignId: string;
  tokenSymbol?: string;
  statusLabel?: string;
  eligible?: boolean;
  onSelect: () => void;
};

function ClaimTokenCell({ tokenSymbol }: { tokenSymbol?: string }) {
  if (!tokenSymbol) {
    return <span className="text-[var(--color-text-tertiary)]">—</span>;
  }

  return (
    <span className="inline-flex items-center gap-2">
      <TokenAvatar
        label={tokenSymbol}
        shielded
        iconSlug={iconSlugFromSymbol(tokenSymbol)}
        size="sm"
      />
      <span className="font-medium">{tokenSymbol}</span>
    </span>
  );
}

function ClaimStatusCell({
  eligible = true,
  statusLabel = 'Eligible',
}: {
  eligible?: boolean;
  statusLabel?: string;
}) {
  if (!eligible) {
    return <span className="text-[var(--color-text-tertiary)]">—</span>;
  }

  return (
    <span className="claim-eligible-badge">
      <HugeiconsIcon icon={CheckmarkCircle02Icon} size={18} className="claim-eligible-badge__icon" />
      <span>{statusLabel}</span>
    </span>
  );
}

export function ClaimCampaignTable({ rows }: { rows: ClaimCampaignTableRow[] }) {
  if (rows.length === 0) return null;

  return (
    <div className="confidrop-table-wrap claim-campaign-table-wrap mt-4 w-full">
      <table className={CLAIM_TABLE_CLASS}>
        <thead>
          <tr className="border-b border-[var(--color-border-light)] bg-[var(--color-surface)]">
            <th className={CLAIM_TH_CLASS}>Campaign ID</th>
            <th className={CLAIM_TH_CLASS}>Token</th>
            <th className={CLAIM_TH_CLASS}>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className="claim-campaign-row border-b border-[var(--color-border-light)] last:border-b-0"
              onClick={row.onSelect}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  row.onSelect();
                }
              }}
              role="button"
              tabIndex={0}
            >
              <td className={`${CLAIM_TD_CLASS} font-mono text-xs`} title={row.campaignId}>
                {shortenAddress(row.campaignId, 10, 8)}
              </td>
              <td className={CLAIM_TD_CLASS}>
                <ClaimTokenCell tokenSymbol={row.tokenSymbol} />
              </td>
              <td className={CLAIM_TD_CLASS}>
                <ClaimStatusCell eligible={row.eligible} statusLabel={row.statusLabel} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
