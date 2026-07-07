import { useState } from 'react';
import type { Address } from 'viem';
import toast from 'react-hot-toast';
import type { AdminActivityRow } from '@/lib/adminActivityHistory';
import {
  fetchAdminAirdropClaimProgress,
  fetchAdminVestingClaimProgress,
} from '@/lib/supabase/adminRepository';

type Props = {
  row: AdminActivityRow;
  adminAddress: Address;
};

function formatAirdropProgress(claimed: number, total: number): string {
  return `${claimed.toLocaleString()} / ${total.toLocaleString()} claimed`;
}

function formatVestingProgress(claimTxCount: number): string {
  if (claimTxCount === 0) return 'Not claimed yet';
  if (claimTxCount === 1) return 'Claimed (1 tx)';
  return `Claimed (${claimTxCount.toLocaleString()} txs)`;
}

export function AdminActivityRecipientsCell({ row, adminAddress }: Props) {
  const [loading, setLoading] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);

  const canCheck = row.kind === 'airdrop' || row.kind === 'vesting';
  const baseLabel = row.recipientsLabel;

  const loadProgress = async () => {
    if (!canCheck || loading) return;

    setLoading(true);
    try {
      if (row.kind === 'airdrop' && row.airdropAddress) {
        const progress = await fetchAdminAirdropClaimProgress(adminAddress, row.airdropAddress);
        if (!progress) {
          toast.error('Could not load claim progress.');
          return;
        }
        setProgressLabel(formatAirdropProgress(progress.claimedCount, progress.recipientCount));
        return;
      }

      if (row.kind === 'vesting' && row.managerAddress && row.vestingId) {
        const progress = await fetchAdminVestingClaimProgress(
          adminAddress,
          row.managerAddress,
          row.vestingId,
        );
        if (!progress) {
          toast.error('Could not load claim progress.');
          return;
        }
        setProgressLabel(formatVestingProgress(progress.claimTxCount));
      }
    } catch {
      toast.error('Could not load claim progress.');
    } finally {
      setLoading(false);
    }
  };

  if (!canCheck) {
    return <span>{baseLabel}</span>;
  }

  const displayLabel = progressLabel ?? baseLabel;

  return (
    <button
      type="button"
      className="admin-history-recipients-btn"
      disabled={loading}
      title={progressLabel ? 'Refresh claim progress' : 'Check claim progress'}
      onClick={(event) => {
        event.stopPropagation();
        void loadProgress();
      }}
    >
      {loading ? 'Checking claims…' : displayLabel}
    </button>
  );
}
