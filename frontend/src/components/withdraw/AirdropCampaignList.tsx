import type { AdminAirdropCampaign } from '@/lib/supabase/adminRepository';
import { formatActivityDateShort } from '@/lib/activityFormat';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import { cn, shortenAddress } from '@/lib/utils';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';

type Props = {
  campaigns: AdminAirdropCampaign[];
  value: AdminAirdropCampaign | null;
  onChange: (campaign: AdminAirdropCampaign) => void;
};

function campaignLabel(campaign: AdminAirdropCampaign): string {
  return campaign.tokenSymbol ?? 'Confidential token';
}

export function AirdropCampaignList({ campaigns, value, onChange }: Props) {
  return (
    <div className="withdraw-campaign-list" role="listbox" aria-label="Airdrop campaigns">
      {campaigns.map((campaign) => {
        const label = campaignLabel(campaign);
        const active = value?.airdropAddress === campaign.airdropAddress;

        return (
          <button
            key={campaign.airdropAddress}
            type="button"
            role="option"
            aria-selected={active}
            className={cn(
              'withdraw-campaign-list__item',
              active && 'withdraw-campaign-list__item--active',
            )}
            onClick={() => onChange(campaign)}
          >
            <TokenAvatar
              label={label}
              shielded
              iconSlug={iconSlugFromSymbol(label)}
              size="sm"
            />
            <span className="withdraw-campaign-list__copy">
              <span className="withdraw-campaign-list__title">{label}</span>
              <span className="withdraw-campaign-list__meta">
                {shortenAddress(campaign.airdropAddress, 8, 6)} ·{' '}
                {formatActivityDateShort(campaign.createdAt)}
              </span>
            </span>
            {campaign.hasWithdrawn ? (
              <span className="withdraw-campaign-list__tag">Withdrawn</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
