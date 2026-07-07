import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAccount } from 'wagmi';
import toast from 'react-hot-toast';
import {
  isSupabaseConfigured,
  listVestingsForRecipientFromDb,
  type StoredVestingRow,
} from '@/lib/supabase/vestingRepository';
import { ClaimCampaignTable } from '@/components/claim/ClaimCampaignTable';
import { ClaimEligibilitySection } from '@/components/claim/ClaimEligibilitySection';
import { ClaimNotEligibleCard } from '@/components/claim/ClaimNotEligibleCard';
import { ClaimLookupSkeleton } from '@/components/ui/Skeleton';
import { WizardSection } from '@/components/wizard/WizardStepGrid';
import { VestingClaimFlow } from './VestingClaimFlow';

type VestingClaimPanelProps = {
  campaignSearch?: string;
};

function matchesVestingSearch(row: StoredVestingRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    row.managerAddress.toLowerCase().includes(q) ||
    String(row.vestingId).includes(q) ||
    (row.tokenSymbol?.toLowerCase().includes(q) ?? false) ||
    (row.memberName?.toLowerCase().includes(q) ?? false)
  );
}

export function VestingClaimPanel({ campaignSearch = '' }: VestingClaimPanelProps) {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<StoredVestingRow[]>([]);
  const [active, setActive] = useState<StoredVestingRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filteredRows = useMemo(
    () => rows.filter((row) => matchesVestingSearch(row, campaignSearch)),
    [rows, campaignSearch],
  );

  const loadRows = useCallback(async () => {
    if (!address || !isSupabaseConfigured()) {
      setRows([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await listVestingsForRecipientFromDb(address);
      setRows(list);
      if (list.length === 1) {
        setActive(list[0]!);
      }
    } catch {
      setError('Could not load your vesting schedules.');
      toast.error('Could not load vesting schedules');
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    setActive(null);
    void loadRows();
  }, [loadRows]);

  if (!isSupabaseConfigured()) {
    return (
      <WizardSection title="Vesting schedules">
        <p className="text-sm text-[var(--color-text-secondary)]">
          Schedule lookup is not available on this deployment. Ask your admin for a direct claim
          link or schedule details.
        </p>
      </WizardSection>
    );
  }

  if (!isConnected) {
    return (
      <p className="text-sm text-[var(--color-text-tertiary)]">
        Connect the wallet that received the vesting schedule.
      </p>
    );
  }

  if (loading) {
    return <ClaimLookupSkeleton />;
  }

  if (active) {
    return <VestingClaimFlow row={active} onDismiss={() => setActive(null)} />;
  }

  if (rows.length === 0) {
    return (
      <ClaimNotEligibleCard
        variant="vesting-empty"
        walletAddress={address}
        detail={error ?? undefined}
      />
    );
  }

  if (filteredRows.length === 0) {
    return (
      <WizardSection title="No matching schedules">
        <p className="text-sm text-[var(--color-text-secondary)]">
          No vesting schedules match your search. Try the manager address, vesting ID, or token
          symbol.
        </p>
      </WizardSection>
    );
  }

  return (
    <ClaimEligibilitySection
      title="Your vesting"
      description="Select a vesting schedule you are eligible for to reveal and claim unlocked tokens."
    >
      <ClaimCampaignTable
        variant="vesting"
        rows={filteredRows.map((row) => ({
          id: `${row.managerAddress}-${row.vestingId}`,
          campaignId: row.managerAddress,
          tokenSymbol: row.tokenSymbol,
          vestingId: row.vestingId,
          memberName: row.memberName,
          memberRole: row.memberRole,
          onSelect: () => setActive(row),
        }))}
      />
    </ClaimEligibilitySection>
  );
}
