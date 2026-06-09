import { HugeiconsIcon } from '@hugeicons/react';
import { GiftIcon, TimeScheduleIcon, ViewOffIcon } from '@hugeicons/core-free-icons';
import type { Address } from 'viem';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { useAirdropTokenMeta } from '@/hooks/useAirdropTokenMeta';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import { shortenAddress } from '@/lib/utils';

export type ClaimNotEligibleVariant = 'airdrop-empty' | 'airdrop-campaign' | 'vesting-empty';

type ClaimNotEligibleCardProps = {
  variant: ClaimNotEligibleVariant;
  walletAddress?: Address;
  campaignId?: string;
  tokenSymbol?: string;
  detail?: string;
};

const COPY: Record<
  ClaimNotEligibleVariant,
  { eyebrow: string; title: string; body: string; hint: string }
> = {
  'airdrop-empty': {
    eyebrow: 'Not eligible',
    title: 'No airdrop allocation found',
    body: 'Your connected wallet is not on any active airdrop recipient list we can see. If you were expecting a drop, confirm you are using the wallet your admin registered.',
    hint: 'Try another wallet, or ask your admin to confirm your address was included before the claim window opened.',
  },
  'airdrop-campaign': {
    eyebrow: 'Not eligible',
    title: 'No allocation for this campaign',
    body: 'Your connected wallet is not on the recipient list for this airdrop. Double-check the campaign ID and that you opened the correct claim link.',
    hint: 'Switch to the wallet that received the allocation, or search a different campaign ID.',
  },
  'vesting-empty': {
    eyebrow: 'Not eligible',
    title: 'No vesting schedule found',
    body: 'Your connected wallet does not have a vesting schedule yet. Schedules appear here once an admin creates one with your address as recipient.',
    hint: 'Connect the wallet your team or investor allocation was issued to, or ask your admin to verify the schedule.',
  },
};

export function ClaimNotEligibleCard({
  variant,
  walletAddress,
  campaignId,
  tokenSymbol,
  detail,
}: ClaimNotEligibleCardProps) {
  const copy = COPY[variant];

  const campaignAddress =
    variant === 'airdrop-campaign' && campaignId ? (campaignId as Address) : undefined;
  const { label: tokenLabel, symbol: resolvedSymbol, registryPair } = useAirdropTokenMeta(
    campaignAddress,
    tokenSymbol,
  );
  const displayToken = tokenSymbol ?? resolvedSymbol ?? registryPair?.symbol;
  const displayTokenLabel = tokenLabel ?? displayToken;

  const HeroIcon =
    variant === 'vesting-empty' ? TimeScheduleIcon : variant === 'airdrop-empty' ? GiftIcon : ViewOffIcon;

  return (
    <div className="claim-not-eligible-wrap">
      <div className="confidrop-modal-card relative overflow-hidden" role="status" aria-live="polite">
        <section className="hero-gradient confidrop-modal-section confidrop-modal-section--hero relative p-8 pb-10 sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            {copy.eyebrow}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <HugeiconsIcon icon={HeroIcon} size={24} className="text-[var(--color-text-primary)]" />
            <h2 className="text-2xl font-semibold sm:text-3xl">{copy.title}</h2>
          </div>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {detail ?? copy.body}
          </p>
        </section>

        <div className="space-y-6 p-6 sm:p-8">
          {displayTokenLabel ? (
            <div className="flex items-center gap-3">
              <TokenAvatar
                label={displayTokenLabel}
                shielded
                iconSlug={iconSlugFromSymbol(displayToken ?? displayTokenLabel)}
                size="md"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                  {variant === 'vesting-empty' ? 'Expected token' : 'Campaign token'}
                </p>
                <p className="truncate text-2xl font-semibold">{displayTokenLabel}</p>
              </div>
            </div>
          ) : null}

          <div className="confidrop-panel px-4 py-5 sm:px-6">
            {walletAddress ? (
              <>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                  Connected wallet
                </p>
                <p className="mt-1 font-mono text-sm">{shortenAddress(walletAddress)}</p>
              </>
            ) : null}
            {campaignId ? (
              <>
                <p
                  className={
                    walletAddress
                      ? 'mt-3 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]'
                      : 'text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]'
                  }
                >
                  Campaign
                </p>
                <p className="mt-1 break-all font-mono text-xs">{campaignId}</p>
              </>
            ) : null}
            <p
              className={
                walletAddress || campaignId
                  ? 'mt-4 text-sm leading-relaxed text-[var(--color-text-secondary)]'
                  : 'text-sm leading-relaxed text-[var(--color-text-secondary)]'
              }
            >
              {copy.hint}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
