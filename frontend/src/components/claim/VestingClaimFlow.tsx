import { useState } from 'react';
import type { Hex } from 'viem';
import { useAccount, usePublicClient } from 'wagmi';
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
import { waitForConfirmedTransaction } from '@/lib/transactionReceipt';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { useDecryptHandle } from '@/hooks/useDecryptHandle';
import { ZamaGate } from '@/components/wizard/ZamaGate';
import { Button } from '@/components/ui/Button';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { ClaimActionPanel } from '@/components/claim/ClaimActionPanel';
import { ClaimFlowLayout, ClaimFlowTokenHeader } from '@/components/claim/ClaimFlowLayout';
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
  const publicClient = usePublicClient();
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
    if (revealedClaimable != null) return;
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
    if (revealedTotal != null) return;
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
        toast.loading('Confirm the claim in your wallet…', { id: 'vest-claim' });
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
        toast.loading('Waiting for on-chain confirmation…', { id: 'vest-claim' });
        await waitForConfirmedTransaction(publicClient, hash as Hex);
        setClaimDone(true);
        queryClient.invalidateQueries({ queryKey: ['tokenops-sdk', 'fhe-vesting'] });
        if (isSupabaseConfigured()) {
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
        toast.success('Tokens claimed to your wallet', { id: 'vest-claim' });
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
        <div className="claim-flow-shell__toolbar">
          <Button variant="secondary" size="sm" onClick={onDismiss}>
            Choose a different schedule
          </Button>
        </div>
      ) : null}

      <div className="claim-flow-shell">
        <ClaimFlowLayout
          header={
            displayToken ? (
              <ClaimFlowTokenHeader
                symbol={displayToken}
                subtitle="Confidential vesting"
                badge={phase ? <PhaseBadge phase={phase} /> : undefined}
              />
            ) : phase ? (
              <div className="claim-flow-workspace__header">
                <PhaseBadge phase={phase} />
              </div>
            ) : undefined
          }
          steps={[
            {
              step: 1,
              title: 'Schedule found',
              subtitle: 'Wallet matched',
              done: walletMatches,
            },
            {
              step: 2,
              title: 'Reveal',
              subtitle: 'Claimable amount',
              done: revealedClaimable != null && revealedClaimable > 0n,
              active:
                walletMatches &&
                (revealedClaimable == null || revealedClaimable === 0n) &&
                !claimDone,
            },
            {
              step: 3,
              title: 'Claim',
              subtitle: 'Receive tokens',
              done: claimDone,
              active: walletMatches && canClaim,
            },
          ]}
          summaryTitle="Your vesting"
          summary={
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
          }
          action={
            walletMatches ? (
              <ClaimActionPanel
                lead={
                  revealedClaimable != null
                    ? 'Your claimable amount is decrypted. Withdraw unlocked tokens to this wallet.'
                    : 'Decrypt your claimable amount, then withdraw unlocked tokens to this wallet.'
                }
                revealedAmount={
                  revealedClaimable != null
                    ? formatBalanceDisplay(revealedClaimable, CONFIDENTIAL_DECIMALS)
                    : undefined
                }
                revealedToken={
                  displayToken ? (
                    <span className="inline-flex items-center gap-2">
                      <TokenAvatar
                        label={displayToken}
                        shielded
                        iconSlug={iconSlugFromSymbol(displayToken)}
                        size="md"
                      />
                      <span>{displayToken}</span>
                    </span>
                  ) : undefined
                }
                revealedCaption={revealedClaimable != null ? 'Claimable now' : undefined}
                maskedHint={CONFIDENTIAL_AMOUNT_MASK}
                footer={
                  <>
                    {revealedTotal != null ? (
                      <p className="mb-2 text-sm text-[var(--color-text-secondary)]">
                        Total allocation:{' '}
                        <span className="font-semibold tabular-nums text-[var(--color-text-primary)]">
                          {formatBalanceDisplay(revealedTotal, CONFIDENTIAL_DECIMALS)}
                          {displayToken ? ` ${displayToken}` : ' tokens'}
                        </span>
                      </p>
                    ) : null}
                    {revealedClaimable == null ? (
                      <p>Reveal claimable amount first — claim unlocks once it is greater than zero.</p>
                    ) : null}
                    {phase === 'pending' && revealedClaimable == null ? (
                      <p className="mt-1">
                        Vesting has not started yet — claimable amount may be zero until the schedule
                        begins.
                      </p>
                    ) : null}
                    {revealedClaimable != null && revealedClaimable === 0n ? (
                      <p className="mt-1">
                        Nothing claimable right now. Tokens unlock over the schedule — check back after
                        the next release interval.
                      </p>
                    ) : null}
                  </>
                }
              >
                <ZamaGate>
                  {revealedClaimable == null ? (
                    <Button
                      variant="secondary"
                      loading={revealingTarget === 'claimable'}
                      disabled={revealingTarget != null}
                      onClick={onRevealClaimable}
                    >
                      Reveal claimable amount
                    </Button>
                  ) : null}
                  {revealedTotal == null ? (
                    <Button
                      variant="secondary"
                      loading={revealingTarget === 'total'}
                      disabled={revealingTarget != null}
                      onClick={onRevealTotal}
                    >
                      Reveal total allocation
                    </Button>
                  ) : null}
                  <Button
                    loading={isClaiming || claim.isPending}
                    disabled={!canClaim || isClaiming || claim.isPending}
                    onClick={onClaim}
                  >
                    {claimDone
                      ? 'Claimed ✓'
                      : isClaiming || claim.isPending
                        ? 'Confirming…'
                        : 'Claim vested tokens'}
                  </Button>
                </ZamaGate>
              </ClaimActionPanel>
            ) : undefined
          }
        />
      </div>
    </>
  );
}

