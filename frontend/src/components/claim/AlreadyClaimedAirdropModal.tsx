import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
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
  /** Claim hub: return to airdrop list instead of offering "View claim page". */
  fromClaimNavigation?: boolean;
};

export function AlreadyClaimedAirdropModal({
  claim,
  onClose,
  fromClaimNavigation = false,
}: Props) {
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

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  });

  const dismiss = () => {
    if (address && !fromClaimNavigation) {
      markAlreadyClaimedModalDismissed(address, claim.airdropAddress);
    }
    onClose();
  };

  const openClaimPage = () => {
    if (address) markAlreadyClaimedModalDismissed(address, claim.airdropAddress);
    onClose();
    navigate(`/claim?tab=airdrop&airdrop=${claim.airdropAddress}`);
  };

  const amountDisplay =
    revealedAmount != null ? formatBalanceDisplay(revealedAmount, CONFIDENTIAL_DECIMALS) : null;

  return createPortal(
    <div
      className="confidrop-modal-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <div
        className="confidrop-modal-card relative w-full max-w-lg overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="already-claimed-airdrop-title"
      >
        <button
          type="button"
          onClick={dismiss}
          className="btn-glass-secondary btn-sm confidrop-btn-icon absolute right-4 top-4 z-20"
          aria-label="Close"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={18} />
        </button>

        <section className="confidrop-modal-section confidrop-modal-section--hero relative p-8 pb-10 sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Already claimed
          </p>
          <div className="mt-3 flex items-center gap-2">
            <CheckCircle2 size={24} className="shrink-0 text-[var(--color-success)]" aria-hidden />
            <h2 id="already-claimed-airdrop-title" className="text-2xl font-semibold sm:text-3xl">
              You&apos;ve claimed this allocation
            </h2>
          </div>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Tokens from this airdrop were already sent to your connected wallet. You don&apos;t need to
            claim again.
          </p>
        </section>

        <div className="space-y-5 p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <TokenAvatar
              label={displayTokenLabel}
              shielded
              iconSlug={iconSlugFromSymbol(displayToken ?? displayTokenLabel)}
              size="md"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                Claimed token
              </p>
              <p className="truncate text-xl font-semibold">{displayTokenLabel}</p>
            </div>
          </div>

          <div className="confidrop-panel-inset px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
              Campaign
            </p>
            <p className="mt-1 break-all font-mono text-xs text-[var(--color-text-primary)]">
              {claim.airdropAddress}
            </p>
          </div>

          <div className="confidrop-panel px-4 py-5 sm:px-6" aria-live="polite">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
              Your allocation
            </p>
            {amountLoading ? (
              <div className="mt-3 flex items-center gap-3">
                <Loader2 className="h-7 w-7 shrink-0 animate-spin text-[var(--color-primary)]" aria-hidden />
                <p className="text-sm text-[var(--color-text-secondary)]">Loading allocation…</p>
              </div>
            ) : amountDisplay ? (
              <p className="mt-2 text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl">
                {amountDisplay}
                <span className="ml-2 text-lg font-semibold text-[var(--color-text-secondary)] sm:text-xl">
                  {displayTokenLabel}
                </span>
              </p>
            ) : (
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Amount is no longer available to decrypt after claiming. Check your wallet balance on the
                Decrypt page or your transaction history.
              </p>
            )}
          </div>

          <div className="confidrop-actions sm:flex-row">
            {fromClaimNavigation ? (
              <Button className="flex-1" onClick={dismiss}>
                Back to my airdrops
              </Button>
            ) : (
              <>
                <Button className="flex-1" variant="secondary" onClick={openClaimPage}>
                  View claim page
                </Button>
                <Button className="flex-1" onClick={dismiss}>
                  Got it
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
