import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon } from '@hugeicons/core-free-icons';
import { useNavigate } from 'react-router-dom';
import { useAccount } from 'wagmi';
import { Button } from '@/components/ui/Button';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { useAirdropTokenMeta } from '@/hooks/useAirdropTokenMeta';
import { useDecryptHandle } from '@/hooks/useDecryptHandle';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { markAlreadyClaimedModalDismissed } from '@/lib/eligibleAirdropHint';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import type { StoredClaimRow } from '@/lib/supabase/claimsRepository';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';

type Props = {
  claim: StoredClaimRow;
  onClose: () => void;
};

export function AlreadyClaimedAirdropModal({ claim, onClose }: Props) {
  const navigate = useNavigate();
  const { address } = useAccount();
  const { decrypt } = useDecryptHandle();

  const [revealedAmount, setRevealedAmount] = useState<bigint | null>(null);
  const [amountLoading, setAmountLoading] = useState(true);

  const { label: tokenLabel, symbol: resolvedSymbol, registryPair } = useAirdropTokenMeta(
    claim.airdropAddress,
    claim.tokenSymbol,
  );
  const displayToken = claim.tokenSymbol ?? resolvedSymbol ?? registryPair?.symbol;
  const displayTokenLabel = tokenLabel ?? displayToken ?? 'Confidential token';

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setAmountLoading(true);
      try {
        const plain = await decrypt({
          handle: claim.payload.encryptedInput.handle,
          contractAddress: claim.airdropAddress,
        });
        if (!cancelled) setRevealedAmount(plain);
      } catch {
        if (!cancelled) setRevealedAmount(null);
      } finally {
        if (!cancelled) setAmountLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [claim.airdropAddress, claim.payload.encryptedInput.handle, decrypt]);

  const dismiss = () => {
    if (address) markAlreadyClaimedModalDismissed(address, claim.airdropAddress);
    onClose();
  };

  const openClaimPage = () => {
    if (address) markAlreadyClaimedModalDismissed(address, claim.airdropAddress);
    onClose();
    navigate(`/claim?tab=airdrop&airdrop=${claim.airdropAddress}`);
  };

  const amountDisplay =
    revealedAmount != null
      ? formatBalanceDisplay(revealedAmount, CONFIDENTIAL_DECIMALS)
      : null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="already-claimed-airdrop-title"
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
            Already claimed
          </p>
          <div className="mt-3 flex items-center gap-2">
            <CheckCircle2 size={24} className="shrink-0 text-[var(--color-text-primary)]" aria-hidden />
            <h2 id="already-claimed-airdrop-title" className="text-2xl font-semibold sm:text-3xl">
              You&apos;ve claimed this allocation
            </h2>
          </div>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Tokens from this campaign were already sent to your connected wallet. You don&apos;t need to
            claim again.
          </p>
        </section>

        <div className="space-y-6 p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <TokenAvatar
              label={displayTokenLabel}
              shielded
              iconSlug={iconSlugFromSymbol(displayToken ?? displayTokenLabel)}
              size="md"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                Token
              </p>
              <p className="truncate text-2xl font-semibold">{displayTokenLabel}</p>
            </div>
          </div>

          <div
            className="border border-[var(--color-border-light)] bg-[var(--color-bg-light)] px-4 py-5 sm:px-6"
            aria-live="polite"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
              Your allocation
            </p>
            {amountLoading ? (
              <div className="mt-3 flex items-center gap-3">
                <Loader2 className="h-8 w-8 shrink-0 animate-spin text-[var(--color-primary)]" aria-hidden />
                <p className="text-sm text-[var(--color-text-secondary)]">Loading allocation…</p>
              </div>
            ) : amountDisplay ? (
              <p className="mt-2 text-5xl font-semibold tabular-nums tracking-tight sm:text-6xl">
                {amountDisplay}
              </p>
            ) : (
              <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
                Amount is no longer available to decrypt after claiming. Check your wallet balance or
                transaction history.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button className="flex-1" variant="secondary" onClick={openClaimPage}>
              View claim page
            </Button>
            <Button className="flex-1" onClick={dismiss}>
              Got it
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
