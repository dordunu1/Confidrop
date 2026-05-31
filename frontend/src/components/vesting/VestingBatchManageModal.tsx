import { useEffect, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon } from '@hugeicons/core-free-icons';
import type { AdminVestingSchedule } from '@/lib/supabase/adminRepository';
import { formatActivityDate } from '@/lib/activityFormat';
import { shortenAddress } from '@/lib/utils';
import { formatVestingMemberDetail, formatVestingMemberLabel } from '@/lib/vestingMemberLabel';
import { VestingManagePanel } from '@/components/vesting/VestingManagePanel';

type Props = {
  rows: AdminVestingSchedule[];
  batchId: string;
  onClose: () => void;
  initialVestingId?: `0x${string}`;
};

export function VestingBatchManageModal({
  rows,
  batchId,
  onClose,
  initialVestingId,
}: Props) {
  const initialIndex = initialVestingId
    ? Math.max(
        0,
        rows.findIndex((r) => r.vestingId.toLowerCase() === initialVestingId.toLowerCase()),
      )
    : 0;

  const [selectedIndex, setSelectedIndex] = useState(initialIndex >= 0 ? initialIndex : 0);
  const selected = rows[selectedIndex] ?? rows[0];

  useEffect(() => {
    if (initialVestingId) {
      const idx = rows.findIndex(
        (r) => r.vestingId.toLowerCase() === initialVestingId.toLowerCase(),
      );
      if (idx >= 0) setSelectedIndex(idx);
    }
  }, [initialVestingId, rows]);

  if (!selected) return null;

  const tokenSymbol = selected.tokenSymbol ?? rows.find((r) => r.tokenSymbol)?.tokenSymbol;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vesting-batch-manage-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative max-h-[90dvh] w-full max-w-2xl overflow-y-auto border border-[var(--color-border-light)] bg-[var(--color-bg-white)] shadow-xl">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="absolute right-4 top-4 z-10 border border-[var(--color-border-light)] bg-[var(--color-bg-white)] p-2"
          aria-label="Close"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={18} />
        </button>

        <div className="hero-gradient border-b border-[var(--color-border-light)] px-6 py-6 sm:px-8 sm:py-7">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Batch vesting
          </p>
          <h2 id="vesting-batch-manage-title" className="mt-2 pr-10 text-xl font-semibold sm:text-2xl">
            {selected.memberName
              ? `${formatVestingMemberLabel(selected)} · batch`
              : `Manage batch · ${rows.length} recipients`}
          </h2>
          <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
            {tokenSymbol ? `${tokenSymbol} · ` : ''}
            {rows.length} recipient{rows.length === 1 ? '' : 's'} · Created{' '}
            {formatActivityDate(selected.createdAt)} · Manager{' '}
            {shortenAddress(selected.managerAddress, 8, 6)}
          </p>
          <p className="mt-1 font-mono text-[10px] text-[var(--color-text-tertiary)]">
            Batch {batchId.slice(0, 8)}…
          </p>
        </div>

        <div className="border-b border-[var(--color-border-light)] px-6 py-4 sm:px-8">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
              Select recipient schedule
            </span>
            <select
              className="w-full border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-2.5 font-mono text-xs sm:text-sm"
              value={selectedIndex}
              onChange={(e) => setSelectedIndex(Number(e.target.value))}
            >
              {rows.map((row, i) => (
                <option key={`${row.vestingId}-${i}`} value={i}>
                  {formatVestingMemberDetail(row)}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
            Schedule details load from-chain per recipient. Pause manager affects every schedule on
            this manager vault.
          </p>
        </div>

        <div className="p-6 sm:p-8">
          <VestingManagePanel row={selected} variant="modal" />
        </div>
      </div>
    </div>
  );
}
