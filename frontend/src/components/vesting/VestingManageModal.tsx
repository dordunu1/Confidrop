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
      className="confidrop-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vesting-manage-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="confidrop-modal confidrop-modal-card--wide relative max-h-[90dvh] w-full overflow-y-auto">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="btn-glass-secondary btn-sm confidrop-btn-icon absolute right-4 top-4 z-10"
          aria-label="Close"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={18} />
        </button>

        <div className="hero-gradient confidrop-modal-section confidrop-modal-section--hero border-b border-[var(--glass-ring)] px-6 py-6 sm:px-8 sm:py-7">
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
