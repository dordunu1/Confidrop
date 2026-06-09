import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon, ViewOffIcon } from '@hugeicons/core-free-icons';
import type { Address } from 'viem';
import { Button } from '@/components/ui/Button';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { useAirdropTokenMeta } from '@/hooks/useAirdropTokenMeta';
import { markIneligibleModalDismissed } from '@/lib/eligibleAirdropHint';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import { shortenAddress } from '@/lib/utils';

type Props = {
  airdropAddress: Address;
  tokenSymbol?: string;
  onClose: () => void;
  walletAddress: Address;
};

export function NotEligibleAirdropModal({
  airdropAddress,
  tokenSymbol,
  onClose,
  walletAddress,
}: Props) {
  const { label: tokenLabel, symbol: resolvedSymbol, registryPair } = useAirdropTokenMeta(
    airdropAddress,
    tokenSymbol,
  );
  const displayToken = tokenSymbol ?? resolvedSymbol ?? registryPair?.symbol;
  const displayTokenLabel = tokenLabel ?? displayToken ?? 'this campaign';

  const dismiss = () => {
    markIneligibleModalDismissed(walletAddress, airdropAddress);
    onClose();
  };

  return (
    <div
      className="confidrop-modal-backdrop fixed inset-0 z-[110] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="not-eligible-airdrop-title"
    >
      <div className="confidrop-modal-card relative w-full overflow-hidden">
        <button
          type="button"
          onClick={dismiss}
          className="btn-glass-secondary btn-sm confidrop-btn-icon absolute right-4 top-4 z-20"
          aria-label="Close"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={18} />
        </button>

        <section className="hero-gradient confidrop-modal-section confidrop-modal-section--hero relative p-8 pb-10 sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Not eligible
          </p>
          <div className="mt-3 flex items-center gap-2">
            <HugeiconsIcon icon={ViewOffIcon} size={24} className="text-[var(--color-text-primary)]" />
            <h2 id="not-eligible-airdrop-title" className="text-2xl font-semibold sm:text-3xl">
              No allocation for this link
            </h2>
          </div>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Your connected wallet is not on the recipient list for this campaign. Double-check you
            opened the correct claim link and wallet.
          </p>
        </section>

        <div className="space-y-6 p-6 sm:p-8">
          {displayToken ? (
            <div className="flex items-center gap-3">
              <TokenAvatar
                label={displayTokenLabel}
                shielded
                iconSlug={iconSlugFromSymbol(displayToken)}
                size="md"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                  Campaign token
                </p>
                <p className="truncate text-2xl font-semibold">{displayTokenLabel}</p>
              </div>
            </div>
          ) : null}

          <div className="confidrop-panel px-4 py-5 sm:px-6 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
              Connected wallet
            </p>
            <p className="mt-1 font-mono text-sm">{shortenAddress(walletAddress)}</p>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
              Campaign
            </p>
            <p className="mt-1 break-all font-mono text-xs">{airdropAddress}</p>
            <p className="mt-4 text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Switch to the wallet that received the allocation, or search a different campaign ID.
            </p>
          </div>

          <Button variant="secondary" className="w-full" onClick={dismiss}>
            Got it
          </Button>
        </div>
      </div>
    </div>
  );
}
