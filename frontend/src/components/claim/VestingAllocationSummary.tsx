import type { ReactNode } from 'react';
import type { Address } from 'viem';
import { X } from 'lucide-react';
import { cn, shortenAddress } from '@/lib/utils';

function CompactCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border border-[var(--color-border-light)] bg-[var(--color-surface)] px-2.5 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
        {label}
      </p>
      <div className="mt-0.5 min-w-0 text-xs font-medium leading-snug text-[var(--color-text-primary)]">
        {children}
      </div>
    </div>
  );
}

function CheckCell({
  label,
  value,
  pass,
}: {
  label: string;
  value: string;
  pass: boolean;
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-1 border border-[var(--color-border-light)] bg-[var(--color-surface)] px-2.5 py-2',
        !pass && 'border-[var(--color-error)]/40',
      )}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
        {label}
      </p>
      <div className="flex items-center gap-1.5">
        {!pass ? (
          <X className="h-3 w-3 shrink-0 text-[var(--color-error)]" strokeWidth={2.5} aria-hidden />
        ) : null}
        <span
          className={cn(
            'truncate text-xs font-semibold',
            pass ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-error)]',
          )}
        >
          {value}
        </span>
      </div>
    </div>
  );
}

export function VestingAllocationSummary({
  managerAddress,
  vestingId,
  recipient,
  scheduleLabel,
  initialUnlockLabel,
  cliffLabel,
  durationLabel,
  releaseCadenceLabel,
  walletMatches,
  address,
}: {
  managerAddress: Address;
  vestingId: `0x${string}`;
  recipient: Address;
  scheduleLabel?: string;
  initialUnlockLabel?: string;
  cliffLabel?: string;
  durationLabel?: string;
  releaseCadenceLabel?: string;
  walletMatches: boolean;
  address?: Address;
}) {
  return (
    <div className="border border-[var(--color-border-light)] bg-[var(--color-bg-white)] p-3 sm:p-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <CompactCell label="Manager">{shortenAddress(managerAddress, 8, 6)}</CompactCell>
        <CompactCell label="Vesting ID">{shortenAddress(vestingId, 10, 8)}</CompactCell>
        <CompactCell label="Recipient">{shortenAddress(recipient, 8, 6)}</CompactCell>
        {scheduleLabel ? <CompactCell label="Schedule">{scheduleLabel}</CompactCell> : null}
        {initialUnlockLabel ? (
          <CompactCell label="Initial unlock">{initialUnlockLabel}</CompactCell>
        ) : null}
        {cliffLabel ? <CompactCell label="Cliff">{cliffLabel}</CompactCell> : null}
        {durationLabel ? <CompactCell label="Duration">{durationLabel}</CompactCell> : null}
        {releaseCadenceLabel ? (
          <CompactCell label="Unlock cadence">{releaseCadenceLabel}</CompactCell>
        ) : null}
      </div>

      <div className="mt-3 border-t border-[var(--color-border-light)] pt-3">
        <CheckCell
          label="Recipient wallet"
          value={walletMatches ? 'Matches' : 'Wrong wallet'}
          pass={walletMatches}
        />
      </div>

      {!walletMatches && address ? (
        <p className="mt-3 text-xs text-[var(--color-error)]">
          Connect {shortenAddress(recipient)} to claim this schedule.
        </p>
      ) : null}
    </div>
  );
}
