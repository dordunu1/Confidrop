import { AlertCircle } from 'lucide-react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon } from '@hugeicons/core-free-icons';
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
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="not-eligible-airdrop-title"
    >
      <div className="relative w-full max-w-lg overflow-hidden border border-[var(--color-border-light)] bg-[var(--color-bg-white)] shadow-2xl">
        <button
          type="button"
          onClick={dismiss}
          className="absolute right-4 top-4 z-20 border border-[var(--color-border-light)] bg-[var(--color-bg-white)]/90 p-2"
          aria-label="Close"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={18} />
        </button>

        <section className="relative border-b border-[var(--color-border-light)] bg-[var(--color-bg-light)] p-8 pb-10 sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Not eligible
          </p>
          <div className="mt-3 flex items-center gap-2">
            <AlertCircle size={24} className="shrink-0 text-[var(--color-text-primary)]" aria-hidden />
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

          <div className="border border-[var(--color-border-light)] bg-[var(--color-bg-light)] px-4 py-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
              Connected wallet
            </p>
            <p className="mt-1 font-mono text-sm">{shortenAddress(walletAddress)}</p>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
              Campaign
            </p>
            <p className="mt-1 break-all font-mono text-xs">{airdropAddress}</p>
          </div>

          <Button variant="secondary" className="w-full" onClick={dismiss}>
            Got it
          </Button>
        </div>
      </div>
    </div>
  );
}
