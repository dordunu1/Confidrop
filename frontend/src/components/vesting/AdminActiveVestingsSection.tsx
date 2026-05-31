import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Address } from 'viem';
import { useAccount } from 'wagmi';
import { HugeiconsIcon } from '@hugeicons/react';
import { RefreshIcon, TimeScheduleIcon } from '@hugeicons/core-free-icons';
import { listAdminVestingSchedules, type AdminVestingSchedule } from '@/lib/supabase/adminRepository';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { formatActivityDate } from '@/lib/activityFormat';
import { shortenAddress } from '@/lib/utils';
import { VestingManageModal } from '@/components/vesting/VestingManageModal';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import { ClaimLookupSkeleton } from '@/components/ui/Skeleton';

function parseManageSelection(
  manager: string | null,
  vesting: string | null,
): { manager: Address; vestingId: `0x${string}` } | null {
  if (!manager?.startsWith('0x') || !vesting?.startsWith('0x')) return null;
  return { manager: manager as Address, vestingId: vesting as `0x${string}` };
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
  /** Bumps list refresh when a new schedule is created in the wizard. */
  refreshKey?: string | null;
};

export function AdminActiveVestingsSection({ refreshKey }: Props) {
  const { address } = useAccount();
  const [searchParams, setSearchParams] = useSearchParams();
  const [rows, setRows] = useState<AdminVestingSchedule[]>([]);
  const [loading, setLoading] = useState(false);
  const [manageRow, setManageRow] = useState<AdminVestingSchedule | null>(null);

  const manageParam = parseManageSelection(
    searchParams.get('manager'),
    searchParams.get('vesting'),
  );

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

  const rowFromParams = useMemo(() => {
    if (!manageParam) return null;
    return (
      rows.find(
        (r) =>
          r.managerAddress.toLowerCase() === manageParam.manager.toLowerCase() &&
          r.vestingId.toLowerCase() === manageParam.vestingId.toLowerCase(),
      ) ?? stubRowFromParams(manageParam.manager, manageParam.vestingId)
    );
  }, [manageParam, rows]);

  useEffect(() => {
    if (rowFromParams) setManageRow(rowFromParams);
  }, [rowFromParams]);

  const openManage = (row: AdminVestingSchedule) => {
    setManageRow(row);
    const params = new URLSearchParams(searchParams);
    params.set('manager', row.managerAddress);
    params.set('vesting', row.vestingId);
    setSearchParams(params, { replace: true });
  };

  const closeManage = () => {
    setManageRow(null);
    const params = new URLSearchParams(searchParams);
    params.delete('manager');
    params.delete('vesting');
    setSearchParams(params, { replace: true });
  };

  return (
    <>
      {manageRow ? <VestingManageModal row={manageRow} onClose={closeManage} /> : null}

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
                    Schedules you created and indexed for recipients. Open one to revoke, pause the
                    manager, or review dates.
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
          ) : !loading && rows.length === 0 ? (
            <p className="px-6 py-5 text-sm text-[var(--color-text-secondary)] sm:px-8">
              No vesting schedules indexed yet. Finish the wizard above — each published schedule
              appears here.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border-light)]">
              {rows.map((row) => (
                <li key={`${row.managerAddress}-${row.vestingId}`}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--color-surface)] sm:px-6"
                    onClick={() => openManage(row)}
                  >
                    {row.tokenSymbol ? (
                      <TokenAvatar
                        label={row.tokenSymbol}
                        shielded
                        iconSlug={iconSlugFromSymbol(row.tokenSymbol)}
                        size="sm"
                      />
                    ) : (
                      <HugeiconsIcon
                        icon={TimeScheduleIcon}
                        size={24}
                        className="shrink-0 text-[var(--color-primary)]"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">
                        {row.tokenSymbol ?? 'Vesting'} → {shortenAddress(row.recipient, 6, 4)}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--color-text-tertiary)]">
                        Created {formatActivityDate(row.createdAt)} · Manager{' '}
                        {shortenAddress(row.managerAddress, 6, 4)}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-[var(--color-primary)]">
                      Manage
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}
