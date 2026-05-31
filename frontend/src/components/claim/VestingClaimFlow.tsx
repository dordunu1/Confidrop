import { useState } from 'react';
import type { Hex } from 'viem';
import { useAccount } from 'wagmi';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  FeeType,
  useClaim,
  useGetClaimableAmount,
  useGetTotalAllocation,
  useManagerFeeInfo,
  useVestingInfo,
} from '@tokenops/sdk/fhe-vesting/react';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { humanizeError } from '@/lib/humanizeError';
import { shortenAddress } from '@/lib/utils';
import { formatVestingMemberLabel } from '@/lib/vestingMemberLabel';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import {
  formatCliffLabel,
  formatInitialUnlockLabel,
  formatVestingDurationDays,
  vestingPhase,
  vestingPhaseLabel,
} from '@/lib/vestingStatus';
import { releaseIntervalLabel } from '@/lib/vestingScheduleExplain';
import type { StoredVestingRow } from '@/lib/supabase/vestingRepository';
import { recordClaimActivity } from '@/lib/supabase/activityRepository';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { useDecryptHandle } from '@/hooks/useDecryptHandle';
import { ZamaGate } from '@/components/wizard/ZamaGate';
import { WizardSection } from '@/components/wizard/WizardStepGrid';
import { Button } from '@/components/ui/Button';
import { StepCard } from '@/components/ui/StepCard';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { VestingAllocationSummary } from '@/components/claim/VestingAllocationSummary';

const CONFIDENTIAL_AMOUNT_MASK = '••••••';

function PhaseBadge({ phase }: { phase: ReturnType<typeof vestingPhase> }) {
  const label = vestingPhaseLabel(phase);
  const tone =
    phase === 'active'
      ? 'border-[var(--color-success)] text-[var(--color-success)]'
      : phase === 'pending'
        ? 'border-[var(--color-border-light)] text-[var(--color-text-secondary)]'
        : phase === 'revoked'
          ? 'border-[var(--color-error)] text-[var(--color-error)]'
          : 'border-[var(--color-text-tertiary)] text-[var(--color-text-tertiary)]';
  return (
    <span
      className={`inline-block border px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${tone}`}
    >
      {label}
    </span>
  );
}

export function VestingClaimFlow({
  row,
  onDismiss,
}: {
  row: StoredVestingRow;
  onDismiss?: () => void;
}) {
  const { address } = useAccount();
  const queryClient = useQueryClient();
  const { decrypt } = useDecryptHandle();

  const [revealedClaimable, setRevealedClaimable] = useState<bigint | null>(null);
  const [revealedTotal, setRevealedTotal] = useState<bigint | null>(null);
  const [claimableHandle, setClaimableHandle] = useState<Hex | undefined>();
  const [claimDone, setClaimDone] = useState(false);
  const [revealingTarget, setRevealingTarget] = useState<'claimable' | 'total' | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);

  const { data: vestingInfo } = useVestingInfo({
    address: row.managerAddress,
    vestingId: row.vestingId,
  });

  const { data: feeInfo } = useManagerFeeInfo({ address: row.managerAddress });

  const getClaimable = useGetClaimableAmount({ address: row.managerAddress });
  const getTotalAllocation = useGetTotalAllocation({ address: row.managerAddress });
  const claim = useClaim({ address: row.managerAddress });

  const walletMatches = Boolean(
    address && row.recipient.toLowerCase() === address.toLowerCase(),
  );

  const displayToken = row.tokenSymbol;
  const phase = vestingInfo ? vestingPhase(vestingInfo) : null;
  const canClaim =
    revealedClaimable != null && revealedClaimable > 0n && Boolean(feeInfo) && !claimDone;

  const scheduleLabel = vestingInfo
    ? `${new Date(vestingInfo.startTimestamp * 1000).toLocaleDateString()} → ${new Date(vestingInfo.endTimestamp * 1000).toLocaleDateString()}`
    : undefined;

  const initialUnlockLabel = vestingInfo
    ? formatInitialUnlockLabel(vestingInfo.initialUnlockBps)
    : undefined;

  const cliffLabel = vestingInfo ? formatCliffLabel(vestingInfo) : undefined;

  const durationLabel = vestingInfo ? formatVestingDurationDays(vestingInfo) : undefined;

  const releaseCadenceLabel = vestingInfo
    ? releaseIntervalLabel(vestingInfo.releaseIntervalSecs)
    : undefined;

  const onRevealClaimable = () => {
    void (async () => {
      setRevealingTarget('claimable');
      try {
        toast.loading('Checking claimable amount…', { id: 'vest-reveal' });
        const { handle } = await getClaimable.mutateAsync({ vestingId: row.vestingId });
        setClaimableHandle(handle);
        const plain = await decrypt({ handle, contractAddress: row.managerAddress });
        setRevealedClaimable(plain);
        toast.success(
          plain != null
            ? displayToken
              ? `Claimable now: ${formatBalanceDisplay(plain, CONFIDENTIAL_DECIMALS)} ${displayToken}`
              : `Claimable now: ${formatBalanceDisplay(plain, CONFIDENTIAL_DECIMALS)}`
            : 'Amount retrieved',
          { id: 'vest-reveal' },
        );
      } catch (e) {
        toast.error(humanizeError(e), { id: 'vest-reveal' });
      } finally {
        setRevealingTarget(null);
      }
    })();
  };

  const onRevealTotal = () => {
    void (async () => {
      setRevealingTarget('total');
      try {
        toast.loading('Fetching total allocation…', { id: 'vest-total' });
        const { handle } = await getTotalAllocation.mutateAsync({ vestingId: row.vestingId });
        const plain = await decrypt({ handle, contractAddress: row.managerAddress });
        setRevealedTotal(plain);
        toast.success(
          plain != null
            ? displayToken
              ? `Total allocation: ${formatBalanceDisplay(plain, CONFIDENTIAL_DECIMALS)} ${displayToken}`
              : `Total allocation: ${formatBalanceDisplay(plain, CONFIDENTIAL_DECIMALS)}`
            : 'Amount retrieved',
          { id: 'vest-total' },
        );
      } catch (e) {
        toast.error(humanizeError(e), { id: 'vest-total' });
      } finally {
        setRevealingTarget(null);
      }
    })();
  };

  const onClaim = () => {
    if (!feeInfo || !address || revealedClaimable == null || revealedClaimable <= 0n) return;
    void (async () => {
      setIsClaiming(true);
      try {
        toast.loading('Claiming vested tokens…', { id: 'vest-claim' });
        let handleForHistory = claimableHandle;
        if (!handleForHistory) {
          try {
            const { handle } = await getClaimable.mutateAsync({ vestingId: row.vestingId });
            handleForHistory = handle;
          } catch {
            /* history decrypt may be unavailable */
          }
        }
        const hash =
          feeInfo.feeType === FeeType.Gas
            ? await claim.mutateAsync({
                vestingId: row.vestingId,
                feeType: FeeType.Gas,
                value: feeInfo.fee,
              })
            : await claim.mutateAsync({
                vestingId: row.vestingId,
                feeType: FeeType.DistributionToken,
              });
        setClaimDone(true);
        queryClient.invalidateQueries({ queryKey: ['tokenops-sdk', 'fhe-vesting'] });
        if (isSupabaseConfigured() && hash) {
          try {
            await recordClaimActivity({
              recipient: address,
              claimType: 'vesting',
              txHash: hash as Hex,
              tokenSymbol: row.tokenSymbol,
              managerAddress: row.managerAddress,
              vestingId: row.vestingId,
              encryptedHandle: handleForHistory,
            });
          } catch {
            /* history is best-effort */
          }
        }
        toast.success('Claim submitted', { id: 'vest-claim' });
      } catch (e) {
        toast.error(humanizeError(e), { id: 'vest-claim' });
      } finally {
        setIsClaiming(false);
      }
    })();
  };

  return (
    <>
      {onDismiss ? (
        <Button className="mt-2" variant="secondary" size="sm" onClick={onDismiss}>
          Choose a different schedule
        </Button>
      ) : null}

      {displayToken ? (
        <div className="mt-6 flex items-center gap-3 border border-[var(--color-border-light)] bg-[var(--color-surface)] px-4 py-3">
          <TokenAvatar
            label={displayToken}
            shielded
            iconSlug={iconSlugFromSymbol(displayToken)}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-lg font-semibold">{displayToken}</p>
              {phase ? <PhaseBadge phase={phase} /> : null}
            </div>
            <p className="text-xs text-[var(--color-text-tertiary)]">Confidential vesting</p>
          </div>
        </div>
      ) : phase ? (
        <div className="mt-6">
          <PhaseBadge phase={phase} />
        </div>
      ) : null}

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <StepCard step={1} title="Schedule found" subtitle="Wallet matched" done={walletMatches} />
        <StepCard
          step={2}
          title="Reveal"
          subtitle="Claimable amount"
          done={revealedClaimable != null && revealedClaimable > 0n}
          active={walletMatches && (revealedClaimable == null || revealedClaimable === 0n) && !claimDone}
        />
        <StepCard
          step={3}
          title="Claim"
          subtitle="Receive tokens"
          done={claimDone}
          active={walletMatches && canClaim}
        />
      </div>

      <WizardSection title="Your vesting">
        <VestingAllocationSummary
          managerAddress={row.managerAddress}
          vestingId={row.vestingId}
          recipient={row.recipient}
          scheduleLabel={scheduleLabel}
          initialUnlockLabel={initialUnlockLabel}
          cliffLabel={cliffLabel}
          durationLabel={durationLabel}
          releaseCadenceLabel={releaseCadenceLabel}
          walletMatches={walletMatches}
          address={address}
        />
      </WizardSection>

      {walletMatches ? (
        <section className="hero-gradient mt-6 p-6 sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Reveal & claim
          </p>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Decrypt your claimable amount, then withdraw unlocked tokens to this wallet.
          </p>
          <ZamaGate>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                variant="secondary"
                loading={revealingTarget === 'claimable'}
                disabled={revealingTarget != null}
                onClick={onRevealClaimable}
              >
                Reveal claimable amount
              </Button>
              <Button
                variant="secondary"
                loading={revealingTarget === 'total'}
                disabled={revealingTarget != null}
                onClick={onRevealTotal}
              >
                Reveal total allocation
              </Button>
              <Button
                loading={isClaiming || claim.isPending}
                disabled={!canClaim || isClaiming}
                onClick={onClaim}
              >
                {claimDone ? 'Claimed ✓' : 'Claim vested tokens'}
              </Button>
            </div>

            {revealedClaimable != null ? (
              <div className="mt-8 flex flex-wrap items-end gap-x-4 gap-y-3">
                <p className="text-4xl font-semibold tabular-nums tracking-tight text-[var(--color-text-primary)] sm:text-5xl">
                  {formatBalanceDisplay(revealedClaimable, CONFIDENTIAL_DECIMALS)}
                </p>
                {displayToken ? (
                  <div className="inline-flex items-center gap-2 pb-1 text-lg font-semibold sm:text-xl">
                    <TokenAvatar
                      label={displayToken}
                      shielded
                      iconSlug={iconSlugFromSymbol(displayToken)}
                      size="md"
                    />
                    <span>{displayToken}</span>
                  </div>
                ) : (
                  <span className="pb-1 text-lg text-[var(--color-text-secondary)]">tokens</span>
                )}
                <p className="w-full text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                  Claimable now
                </p>
              </div>
            ) : (
              <p className="mt-4 text-sm text-[var(--color-text-secondary)]">
                Amounts stay encrypted ({CONFIDENTIAL_AMOUNT_MASK}) until you reveal.
              </p>
            )}

            {revealedTotal != null ? (
              <p className="mt-4 text-sm text-[var(--color-text-secondary)]">
                Total allocation:{' '}
                <span className="font-semibold tabular-nums text-[var(--color-text-primary)]">
                  {formatBalanceDisplay(revealedTotal, CONFIDENTIAL_DECIMALS)}
                  {displayToken ? ` ${displayToken}` : ' tokens'}
                </span>
              </p>
            ) : null}

            {revealedClaimable == null ? (
              <p className="mt-3 text-xs text-[var(--color-text-secondary)]">
                Reveal claimable amount first — claim unlocks once it is greater than zero.
              </p>
            ) : null}
            {phase === 'pending' && revealedClaimable == null ? (
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                Vesting has not started yet — claimable amount may be zero until the schedule begins.
              </p>
            ) : null}
            {revealedClaimable != null && revealedClaimable === 0n ? (
              <p className="mt-3 text-xs text-[var(--color-text-secondary)]">
                Nothing claimable right now. Tokens unlock over the schedule — check back after the
                next release interval.
              </p>
            ) : null}
          </ZamaGate>
        </section>
      ) : null}
    </>
  );
}

export function VestingScheduleCard({
  row,
  onSelect,
}: {
  row: StoredVestingRow;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className="flex w-full items-start gap-3 border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-4 py-3 text-left transition-colors hover:border-[var(--color-primary)]"
      onClick={onSelect}
    >
      {row.tokenSymbol ? (
        <TokenAvatar
          label={row.tokenSymbol}
          shielded
          iconSlug={iconSlugFromSymbol(row.tokenSymbol)}
          size="sm"
        />
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {row.memberName ? formatVestingMemberLabel(row) : (row.tokenSymbol ?? 'Vesting schedule')}
        </p>
        <p className="mt-1 text-xs text-[var(--color-text-tertiary)]">
          {row.memberName && row.tokenSymbol ? `${row.tokenSymbol} · ` : ''}
          Manager {shortenAddress(row.managerAddress, 8, 6)}
        </p>
      </div>
    </button>
  );
}
