import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Address } from 'viem';
import { useAccount } from 'wagmi';
import { HugeiconsIcon } from '@hugeicons/react';
import { RefreshIcon, TimeScheduleIcon } from '@hugeicons/core-free-icons';
import { listAdminVestingSchedules, type AdminVestingSchedule } from '@/lib/supabase/adminRepository';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import {
  findAdminVestingBatch,
  findAdminVestingRow,
  groupAdminVestingSchedules,
  type AdminVestingListEntry,
} from '@/lib/vestingAdminGroups';
import { formatActivityDate } from '@/lib/activityFormat';
import { shortenAddress } from '@/lib/utils';
import { formatVestingMemberLabel } from '@/lib/vestingMemberLabel';
import { VestingManageModal } from '@/components/vesting/VestingManageModal';
import { VestingBatchManageModal } from '@/components/vesting/VestingBatchManageModal';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import { ClaimLookupSkeleton } from '@/components/ui/Skeleton';

function parseManageSelection(searchParams: URLSearchParams): {
  batchId: string | null;
  manager: Address | null;
  vestingId: `0x${string}` | null;
} {
  const batch = searchParams.get('batch');
  const manager = searchParams.get('manager');
  const vesting = searchParams.get('vesting');
  return {
    batchId: batch,
    manager: manager?.startsWith('0x') ? (manager as Address) : null,
    vestingId: vesting?.startsWith('0x') ? (vesting as `0x${string}`) : null,
  };
}

function stubRowFromParams(
  manager: Address,
  vestingId: `0x${string}`,
): AdminVestingSchedule {
  return {
    managerAddress: manager,
    vestingId,
    recipient: '0x0000000000000000000000000000000000000000' as Address,
    chainId: 11155111,
    createdAt: new Date().toISOString(),
  };
}

type Props = {
  refreshKey?: string | null;
};

export function AdminActiveVestingsSection({ refreshKey }: Props) {
  const { address } = useAccount();
  const [searchParams, setSearchParams] = useSearchParams();
  const [rows, setRows] = useState<AdminVestingSchedule[]>([]);
  const [loading, setLoading] = useState(false);

  const manageParam = parseManageSelection(searchParams);
  const listEntries = useMemo(() => groupAdminVestingSchedules(rows), [rows]);

  const activeBatch = useMemo(() => {
    if (!manageParam.batchId) return null;
    return findAdminVestingBatch(listEntries, manageParam.batchId);
  }, [manageParam.batchId, listEntries]);

  const activeRow = useMemo(() => {
    if (activeBatch || !manageParam.manager || !manageParam.vestingId) return null;
    return (
      findAdminVestingRow(rows, manageParam.manager, manageParam.vestingId) ??
      stubRowFromParams(manageParam.manager, manageParam.vestingId)
    );
  }, [activeBatch, manageParam.manager, manageParam.vestingId, rows]);

  const load = useCallback(async () => {
    if (!address || !isSupabaseConfigured()) {
      setRows([]);
      return;
    }
    setLoading(true);
    try {
      const list = await listAdminVestingSchedules(address);
      setRows(list);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const openManageSingle = (row: AdminVestingSchedule) => {
    const params = new URLSearchParams(searchParams);
    params.delete('batch');
    params.set('manager', row.managerAddress);
    params.set('vesting', row.vestingId);
    setSearchParams(params, { replace: true });
  };

  const openManageBatch = (entry: Extract<AdminVestingListEntry, { kind: 'batch' }>) => {
    const params = new URLSearchParams(searchParams);
    params.delete('manager');
    params.delete('vesting');
    params.set('batch', entry.batchId);
    setSearchParams(params, { replace: true });
  };

  const closeManage = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('manager');
    params.delete('vesting');
    params.delete('batch');
    setSearchParams(params, { replace: true });
  };

  return (
    <>
      {activeRow ? <VestingManageModal row={activeRow} onClose={closeManage} /> : null}
      {activeBatch ? (
        <VestingBatchManageModal
          rows={activeBatch.rows}
          batchId={activeBatch.batchId}
          initialVestingId={manageParam.vestingId ?? undefined}
          onClose={closeManage}
        />
      ) : null}

      <section className="mt-10 border-t border-[var(--color-border-light)] pt-10">
        <div className="overflow-hidden border border-[var(--color-border-light)] bg-[var(--color-bg-white)] shadow-[0_1px_2px_rgb(0_0_0/0.06),0_8px_24px_rgb(0_0_0/0.06)]">
          <div className="hero-gradient border-b border-[var(--color-border-light)] p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <HugeiconsIcon
                  icon={TimeScheduleIcon}
                  size={28}
                  className="mt-0.5 shrink-0 text-[var(--color-primary)]"
                />
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold sm:text-2xl">Your vesting schedules</h2>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
                    Schedules you created and indexed for recipients. Batch runs appear as one row —
                    open to manage each recipient inside the batch.
                  </p>
                </div>
              </div>
              {isSupabaseConfigured() ? (
                <button
                  type="button"
                  onClick={() => void load()}
                  disabled={loading}
                  className="shrink-0 border border-[var(--color-border-light)] bg-[var(--color-bg-white)] p-2.5 transition-colors hover:bg-[var(--color-surface)] disabled:opacity-50"
                  aria-label="Refresh schedules"
                  title="Refresh schedules"
                >
                  <HugeiconsIcon
                    icon={RefreshIcon}
                    size={18}
                    className={loading ? 'animate-spin' : undefined}
                  />
                </button>
              ) : null}
            </div>
          </div>

          {!isSupabaseConfigured() ? (
            <p className="px-6 py-5 text-sm text-[var(--color-text-secondary)] sm:px-8">
              Connect Supabase to list schedules you published from this wallet.
            </p>
          ) : loading && rows.length === 0 ? (
            <div className="px-4 py-4">
              <ClaimLookupSkeleton />
            </div>
          ) : !loading && listEntries.length === 0 ? (
            <p className="px-6 py-5 text-sm text-[var(--color-text-secondary)] sm:px-8">
              No vesting schedules indexed yet. Finish the wizard above — each published schedule
              appears here.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border-light)]">
              {listEntries.map((entry) =>
                entry.kind === 'batch' ? (
                  <BatchListRow
                    key={entry.batchId}
                    entry={entry}
                    onManage={() => openManageBatch(entry)}
                  />
                ) : (
                  <SingleListRow
                    key={`${entry.row.managerAddress}-${entry.row.vestingId}`}
                    row={entry.row}
                    onManage={() => openManageSingle(entry.row)}
                  />
                ),
              )}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}

function SingleListRow({
  row,
  onManage,
}: {
  row: AdminVestingSchedule;
  onManage: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--color-surface)] sm:px-6"
        onClick={onManage}
      >
        <TokenOrIcon symbol={row.tokenSymbol} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {row.tokenSymbol ?? 'Vesting'} → {formatVestingMemberLabel(row)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--color-text-tertiary)]">
            {row.memberName ? `${shortenAddress(row.recipient, 6, 4)} · ` : ''}
            Created {formatActivityDate(row.createdAt)} · Manager{' '}
            {shortenAddress(row.managerAddress, 6, 4)}
          </p>
        </div>
        <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-[var(--color-primary)]">
          Manage
        </span>
      </button>
    </li>
  );
}

function BatchListRow({
  entry,
  onManage,
}: {
  entry: Extract<AdminVestingListEntry, { kind: 'batch' }>;
  onManage: () => void;
}) {
  const tokenSymbol = entry.rows.find((r) => r.tokenSymbol)?.tokenSymbol;
  const manager = entry.rows[0]?.managerAddress;
  const namedCount = entry.rows.filter((r) => r.memberName?.trim()).length;
  const batchLabel =
    namedCount > 0
      ? `${namedCount} named team member${namedCount === 1 ? '' : 's'}`
      : `${entry.rows.length} recipients`;

  return (
    <li>
      <button
        type="button"
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--color-surface)] sm:px-6"
        onClick={onManage}
      >
        <TokenOrIcon symbol={tokenSymbol} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {tokenSymbol ?? 'Vesting'} batch · {batchLabel}
          </p>
          <p className="mt-0.5 text-xs text-[var(--color-text-tertiary)]">
            Created {formatActivityDate(entry.sortAt)}
            {manager ? ` · Manager ${shortenAddress(manager, 6, 4)}` : ''}
          </p>
        </div>
        <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-[var(--color-primary)]">
          Manage batch
        </span>
      </button>
    </li>
  );
}

function TokenOrIcon({ symbol }: { symbol?: string }) {
  if (symbol) {
    return (
      <TokenAvatar
        label={symbol}
        shielded
        iconSlug={iconSlugFromSymbol(symbol)}
        size="sm"
      />
    );
  }
  return (
    <HugeiconsIcon icon={TimeScheduleIcon} size={24} className="shrink-0 text-[var(--color-primary)]" />
  );
}
