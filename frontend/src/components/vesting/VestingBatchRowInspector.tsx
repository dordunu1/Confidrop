import type { VestingBatchRow } from '@/lib/vestingBatch';
import { rowsHaveDistinctSchedules } from '@/lib/vestingBatch';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { describeCliffScenario, releaseIntervalLabel } from '@/lib/vestingScheduleExplain';
import { formatVestingMemberDetail, formatVestingMemberLabel } from '@/lib/vestingMemberLabel';
import { DetailCardsPanel } from '@/components/ui/DetailCardsPanel';

type Props = {
  rows: VestingBatchRow[];
  decimals: number;
  selectedIndex: number;
  onSelectedIndexChange: (index: number) => void;
  perRowSchedule: boolean;
};

export function VestingBatchRowInspector({
  rows,
  decimals,
  selectedIndex,
  onSelectedIndexChange,
  perRowSchedule,
}: Props) {
  const safeIndex = Math.min(Math.max(0, selectedIndex), Math.max(0, rows.length - 1));
  const row = rows[safeIndex];
  if (!row) return null;

  const perRow =
    perRowSchedule || rowsHaveDistinctSchedules(rows);

  return (
    <div className="border border-[var(--color-border-light)] bg-[var(--color-bg-white)] p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
            Review recipient
          </p>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Recipient {safeIndex + 1} of {rows.length}
            {perRow ? ' · per-row schedule from import' : ' · shared schedule applies'}
          </p>
        </div>
        <label className="block min-w-[min(100%,20rem)] flex-1 sm:max-w-md">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
            Select address
          </span>
          <select
            className="w-full border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-2.5 font-mono text-xs sm:text-sm"
            value={safeIndex}
            onChange={(e) => onSelectedIndexChange(Number(e.target.value))}
          >
            {rows.map((r, i) => (
              <option key={`${r.address}-${i}`} value={i}>
                {formatVestingMemberDetail(r)} · {formatBalanceDisplay(r.amount, decimals)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <DetailCardsPanel
        className="mt-4"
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
          {
            id: 'address',
            label: 'Recipient',
            value: row.address,
            mono: true,
          },
          {
            id: 'amount',
            label: 'Allocation',
            value: formatBalanceDisplay(row.amount, decimals),
          },
          {
            id: 'duration',
            label: 'Duration',
            value: `${row.durationDays} days`,
          },
          {
            id: 'cliff',
            label: 'Cliff',
            value: `${row.cliffDays} days`,
          },
          {
            id: 'initial',
            label: 'Initial unlock',
            value: `${row.initialUnlockPct}%`,
          },
          {
            id: 'cadence',
            label: 'Unlock cadence',
            value: releaseIntervalLabel(row.releaseIntervalSecs),
          },
        ]}
      />

      <p className="mt-4 text-sm text-[var(--color-text-secondary)]">
        {describeCliffScenario({
          durationDays: row.durationDays,
          cliffDays: row.cliffDays,
          initialUnlockPct: row.initialUnlockPct,
        })}
      </p>
    </div>
  );
}
