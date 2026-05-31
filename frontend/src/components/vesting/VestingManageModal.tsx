import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon } from '@hugeicons/core-free-icons';
import type { AdminVestingSchedule } from '@/lib/supabase/adminRepository';
import { VestingManagePanel } from '@/components/vesting/VestingManagePanel';

type Props = {
  row: AdminVestingSchedule;
  onClose: () => void;
};

export function VestingManageModal({ row, onClose }: Props) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vesting-manage-title"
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
            Vesting manager
          </p>
          <h2 id="vesting-manage-title" className="mt-2 pr-10 text-xl font-semibold sm:text-2xl">
            Manage schedule
          </h2>
          <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
            Revoke, pause the manager, or review on-chain dates for this allocation.
          </p>
        </div>

        <div className="p-6 sm:p-8">
          <VestingManagePanel row={row} variant="modal" />
        </div>
      </div>
    </div>
  );
}
