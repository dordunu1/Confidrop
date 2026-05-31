import { useQueryClient } from '@tanstack/react-query';
import type { Hex } from 'viem';
import toast from 'react-hot-toast';
import {
  useManagerPaused,
  usePause,
  useRevokeVesting,
  useUnpause,
  useVestingInfo,
} from '@tokenops/sdk/fhe-vesting/react';
import type { AdminVestingSchedule } from '@/lib/supabase/adminRepository';
import { humanizeError } from '@/lib/humanizeError';
import { shortenAddress } from '@/lib/utils';
import {
  formatScheduleDate,
  isVestingLive,
  vestingPhase,
  vestingPhaseLabel,
} from '@/lib/vestingStatus';
import { formatVestingMemberLabel } from '@/lib/vestingMemberLabel';
import { Button } from '@/components/ui/Button';
import { DetailCardsPanel } from '@/components/ui/DetailCardsPanel';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';

type Props = {
  row: AdminVestingSchedule;
  /** When shown inside VestingManageModal, omit duplicate header/close. */
  variant?: 'modal' | 'inline';
  onClose?: () => void;
};

export function VestingManagePanel({ row, variant = 'inline', onClose }: Props) {
  const inModal = variant === 'modal';
  const queryClient = useQueryClient();
  const manager = row.managerAddress;
  const vestingId = row.vestingId;

  const { data: info, isLoading, refetch } = useVestingInfo({
    address: manager,
    vestingId,
  });

  const { data: paused } = useManagerPaused({ address: manager });

  const revoke = useRevokeVesting({ address: manager });
  const pauseManager = usePause({ address: manager });
  const unpauseManager = useUnpause({ address: manager });

  const phase = info
    ? vestingPhase({
        startTimestamp: info.startTimestamp,
        endTimestamp: info.endTimestamp,
        revokeTimestamp: info.revokeTimestamp,
      })
    : null;

  const live = phase != null && isVestingLive(phase);
  const canRevoke =
    info?.isRevocable === true &&
    phase !== 'revoked' &&
    phase !== 'ended' &&
    (info.revokeTimestamp ?? 0) === 0;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['tokenops-sdk', 'fhe-vesting'] });
    void refetch();
  };

  const onRevoke = async () => {
    if (!canRevoke) return;
    const ok = window.confirm(
      'Revoke this vesting? Unvested tokens return to the manager vault. This cannot be undone.',
    );
    if (!ok) return;
    try {
      toast.loading('Revoking vesting…', { id: 'vest-revoke' });
      await revoke.mutateAsync({ vestingId: vestingId as Hex });
      invalidate();
      toast.success('Vesting revoked', { id: 'vest-revoke' });
    } catch (e) {
      toast.error(humanizeError(e), { id: 'vest-revoke' });
    }
  };

  const onTogglePause = async () => {
    try {
      if (paused) {
        toast.loading('Unpausing manager…', { id: 'vest-pause' });
        await unpauseManager.mutateAsync(undefined);
        toast.success('Manager unpaused — claims allowed again', { id: 'vest-pause' });
      } else {
        toast.loading('Pausing manager…', { id: 'vest-pause' });
        await pauseManager.mutateAsync(undefined);
        toast.success('Manager paused — new claims blocked', { id: 'vest-pause' });
      }
      invalidate();
    } catch (e) {
      toast.error(humanizeError(e), { id: 'vest-pause' });
    }
  };

  if (isLoading && !info) {
    return (
      <p className="text-sm text-[var(--color-text-secondary)]">Loading on-chain schedule…</p>
    );
  }

  if (!info) {
    return (
      <p className="text-sm text-[var(--color-error)]">
        Could not load vesting on this manager. Check the vesting ID and network.
      </p>
    );
  }

  const initialPct = (info.initialUnlockBps / 100).toFixed(2);
  const cliffPct = (info.cliffAmountBps / 100).toFixed(2);
  const releaseLabel =
    info.releaseIntervalSecs === 0
      ? 'Continuous'
      : info.releaseIntervalSecs === 3600
        ? 'Hourly'
        : info.releaseIntervalSecs === 86400
          ? 'Daily'
          : `${info.releaseIntervalSecs}s steps`;

  return (
    <div className="space-y-5">
      {!inModal ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {row.tokenSymbol ? (
              <TokenAvatar
                label={row.tokenSymbol}
                shielded
                iconSlug={iconSlugFromSymbol(row.tokenSymbol)}
                size="sm"
              />
            ) : null}
            <div>
              <p className="text-lg font-semibold">Manage vesting</p>
              <p className="text-sm text-[var(--color-text-secondary)]">
                Status:{' '}
                <span className="font-semibold text-[var(--color-text-primary)]">
                  {phase ? vestingPhaseLabel(phase) : '—'}
                </span>
                {paused ? ' · Manager paused' : ''}
              </p>
            </div>
          </div>
          {onClose ? (
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-[var(--color-text-secondary)]">
          Status:{' '}
          <span className="font-semibold text-[var(--color-text-primary)]">
            {phase ? vestingPhaseLabel(phase) : '—'}
          </span>
          {paused ? ' · Manager paused' : ''}
        </p>
      )}

      <DetailCardsPanel
        items={[
          ...(row.memberName || row.memberRole
            ? [
                {
                  id: 'member',
                  label: 'Team member',
                  value: formatVestingMemberLabel(row),
                },
              ]
            : []),
          { id: 'recipient', label: 'Recipient', value: shortenAddress(info.recipient), mono: true },
          { id: 'manager', label: 'Manager', value: shortenAddress(manager), mono: true },
          { id: 'vesting', label: 'Vesting ID', value: shortenAddress(vestingId, 10, 8), mono: true },
          { id: 'start', label: 'Starts', value: formatScheduleDate(info.startTimestamp) },
          { id: 'end', label: 'Ends', value: formatScheduleDate(info.endTimestamp) },
          {
            id: 'cliff',
            label: 'Cliff date',
            value: formatScheduleDate(info.cliffReleaseTimestamp),
          },
          { id: 'initial', label: 'Initial unlock', value: `${initialPct}%` },
          { id: 'cliffbps', label: 'Cliff unlock', value: `${cliffPct}%` },
          { id: 'release', label: 'Unlock cadence', value: releaseLabel },
          {
            id: 'revocable',
            label: 'Revocable',
            value: info.isRevocable ? 'Yes' : 'No',
          },
        ]}
      />

      <div className="flex flex-wrap gap-2">
        {canRevoke ? (
          <Button
            variant="secondary"
            loading={revoke.isPending}
            onClick={() => void onRevoke()}
          >
            Revoke vesting
          </Button>
        ) : null}
        {live ? (
          <Button
            variant="secondary"
            loading={pauseManager.isPending || unpauseManager.isPending}
            onClick={() => void onTogglePause()}
          >
            {paused ? 'Unpause manager' : 'Pause manager (block claims)'}
          </Button>
        ) : null}
      </div>

      <p className="text-xs text-[var(--color-text-tertiary)]">
        Revoke stops future unlocks and returns unvested tokens to the manager. Pause blocks all
        recipients from claiming on this manager until you unpause. Amounts stay encrypted on-chain.
      </p>
    </div>
  );
}
