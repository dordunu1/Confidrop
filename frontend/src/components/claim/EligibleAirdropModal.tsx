import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowRight01Icon,
  Cancel01Icon,
  GiftIcon,
  ViewIcon,
  ViewOffIcon,
} from '@hugeicons/core-free-icons';
import {
  useAirdropIsSignatureClaimed,
  useGetClaimAmount,
} from '@tokenops/sdk/fhe-airdrop/react';
import { useAccount } from 'wagmi';
import { ConfettiCelebration } from '@/components/claim/ConfettiCelebration';
import { Button } from '@/components/ui/Button';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { useAirdropTokenMeta } from '@/hooks/useAirdropTokenMeta';
import { useDecryptHandle } from '@/hooks/useDecryptHandle';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { humanizeError } from '@/lib/humanizeError';
import { markEligibleModalDismissed } from '@/lib/eligibleAirdropHint';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import type { StoredClaimRow } from '@/lib/supabase/claimsRepository';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import { cn } from '@/lib/utils';

const AMOUNT_MASK = '••••••';

type Props = {
  claim: StoredClaimRow;
  onClose: () => void;
  onSkip: () => void;
};

export function EligibleAirdropModal({ claim, onClose, onSkip }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { address } = useAccount();
  const { decrypt } = useDecryptHandle();
  const getClaimAmount = useGetClaimAmount({ address: claim.airdropAddress });

  const [amountVisible, setAmountVisible] = useState(false);
  const [revealedAmount, setRevealedAmount] = useState<bigint | null>(null);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [showConfetti, setShowConfetti] = useState(true);
  const [isRevealing, setIsRevealing] = useState(false);
  const [revealPhase, setRevealPhase] = useState<'access' | 'decrypt'>('access');

  const alreadyClaimed = useAirdropIsSignatureClaimed({
    address: claim.airdropAddress,
    user: address,
    encryptedAmountHandle: claim.payload.encryptedInput.handle,
  });

  const { label: tokenLabel, symbol: resolvedSymbol, registryPair } = useAirdropTokenMeta(
    claim.airdropAddress,
    claim.tokenSymbol,
  );
  const displayToken = claim.tokenSymbol ?? resolvedSymbol ?? registryPair?.symbol;
  const displayTokenLabel = tokenLabel ?? displayToken ?? 'Confidential token';

  useEffect(() => {
    setShowConfetti(true);
    const timer = window.setTimeout(() => setShowConfetti(false), 4200);
    return () => window.clearTimeout(timer);
  }, [claim.airdropAddress]);

  useEffect(() => {
    if (alreadyClaimed.data !== true || !address) return;
    markEligibleModalDismissed(address, claim.airdropAddress);
    onSkip();
  }, [alreadyClaimed.data, address, claim.airdropAddress, onSkip]);

  const dismiss = () => {
    if (address) markEligibleModalDismissed(address, claim.airdropAddress);
    onClose();
  };

  const revealAmount = async () => {
    if (revealedAmount != null) return;
    setIsRevealing(true);
    setRevealError(null);
    try {
      setRevealPhase('access');
      const { handle } = await getClaimAmount.mutateAsync(claim.payload);
      setRevealPhase('decrypt');
      const plain = await decrypt({ handle, contractAddress: claim.airdropAddress });
      setRevealedAmount(plain);
    } catch (e) {
      setRevealError(humanizeError(e));
      setAmountVisible(false);
    } finally {
      setIsRevealing(false);
    }
  };

  const toggleAmountVisibility = async () => {
    if (amountVisible) {
      setAmountVisible(false);
      return;
    }
    setAmountVisible(true);
    if (revealedAmount == null) {
      await revealAmount();
    }
  };

  const proceedToClaim = () => {
    if (address) markEligibleModalDismissed(address, claim.airdropAddress);
    onClose();
    const onClaimPage = location.pathname === '/claim';
    const currentAirdrop = searchParams.get('airdrop');
    if (
      onClaimPage &&
      currentAirdrop?.toLowerCase() === claim.airdropAddress.toLowerCase()
    ) {
      return;
    }
    navigate(`/claim?tab=airdrop&airdrop=${claim.airdropAddress}`);
  };

  const amountDisplay =
    amountVisible && revealedAmount != null
      ? formatBalanceDisplay(revealedAmount, CONFIDENTIAL_DECIMALS)
      : AMOUNT_MASK;

  const revealStatusText =
    revealPhase === 'access'
      ? 'Confirm the transaction in your wallet…'
      : 'Decrypting your allocation…';

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="eligible-airdrop-title"
    >
      <div className="relative w-full max-w-lg overflow-hidden border border-[var(--color-border-light)] bg-[var(--color-bg-white)] shadow-2xl">
        <ConfettiCelebration active={showConfetti} />

        <button
          type="button"
          onClick={dismiss}
          className="absolute right-4 top-4 z-20 border border-[var(--color-border-light)] bg-[var(--color-bg-white)]/90 p-2"
          aria-label="Close"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={18} />
        </button>

        <section className="hero-gradient relative p-8 pb-10 sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            You&apos;re eligible
          </p>
          <div className="mt-3 flex items-center gap-2">
            <HugeiconsIcon icon={GiftIcon} size={24} className="text-[var(--color-text-primary)]" />
            <h2 id="eligible-airdrop-title" className="text-2xl font-semibold sm:text-3xl">
              Confidential airdrop found
            </h2>
          </div>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Your wallet has an encrypted allocation waiting. Reveal the amount when you&apos;re ready — only you can
            decrypt it.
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
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                  Your allocation
                </p>
                {isRevealing ? (
                  <div className="mt-3 flex items-center gap-3">
                    <Loader2
                      className="h-9 w-9 shrink-0 animate-spin text-[var(--color-primary)]"
                      aria-hidden
                    />
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-[var(--color-text-primary)]">
                        Revealing allocation…
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-tertiary)]">
                        {revealStatusText}
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <p
                      className={cn(
                        'mt-2 font-semibold tabular-nums tracking-tight',
                        amountVisible && revealedAmount != null ? 'text-5xl sm:text-6xl' : 'text-4xl sm:text-5xl',
                      )}
                    >
                      {amountDisplay}
                    </p>
                    {!amountVisible ? (
                      <p className="mt-2 text-xs text-[var(--color-text-tertiary)]">
                        Hidden for privacy — tap the eye to reveal with your wallet.
                      </p>
                    ) : null}
                  </>
                )}
                {revealError ? (
                  <p className="mt-2 text-xs text-[var(--color-error)]">{revealError}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => void toggleAmountVisibility()}
                disabled={isRevealing}
                className="shrink-0 border border-[var(--color-border-light)] bg-[var(--color-bg-white)] p-2.5 transition-colors hover:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                aria-label={amountVisible ? 'Hide allocation amount' : 'Reveal allocation amount'}
                title={amountVisible ? 'Hide amount' : 'Reveal amount'}
              >
                {isRevealing ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[var(--color-primary)]" aria-hidden />
                ) : (
                  <HugeiconsIcon icon={amountVisible ? ViewOffIcon : ViewIcon} size={20} />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button className="flex-1 gap-2" onClick={proceedToClaim}>
              Proceed to claim
              <HugeiconsIcon icon={ArrowRight01Icon} size={18} />
            </Button>
            <Button variant="secondary" className="flex-1" onClick={dismiss}>
              Not now
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
