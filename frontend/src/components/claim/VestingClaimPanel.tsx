import { useCallback, useEffect, useState } from 'react';
import { useAccount } from 'wagmi';
import toast from 'react-hot-toast';
import {
  isSupabaseConfigured,
  listVestingsForRecipientFromDb,
  type StoredVestingRow,
} from '@/lib/supabase/vestingRepository';
import { ClaimLookupSkeleton } from '@/components/ui/Skeleton';
import { WizardSection } from '@/components/wizard/WizardStepGrid';
import { VestingClaimFlow, VestingScheduleCard } from './VestingClaimFlow';

export function VestingClaimPanel() {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<StoredVestingRow[]>([]);
  const [active, setActive] = useState<StoredVestingRow | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      <WizardSection title="No vesting schedules">
        <p className="text-sm text-[var(--color-text-secondary)]">
          {error ??
            'No vesting schedules found for this wallet yet. Ask your admin to create a schedule with your address as recipient.'}
        </p>
      </WizardSection>
    );
  }

  return (
    <WizardSection
      title="Your vesting schedules"
      description="Select a schedule to reveal and claim unlocked tokens."
    >
      <div className="space-y-2">
        {rows.map((row) => (
          <VestingScheduleCard
            key={`${row.managerAddress}-${row.vestingId}`}
            row={row}
            onSelect={() => setActive(row)}
          />
        ))}
      </div>
    </WizardSection>
  );
}
