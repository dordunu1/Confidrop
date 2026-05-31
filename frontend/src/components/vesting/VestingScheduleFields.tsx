import {
  CLIFF_FIELD_HINT,
  describeCliffScenario,
  INITIAL_UNLOCK_HINT,
  RELEASE_INTERVAL_OPTIONS,
} from '@/lib/vestingScheduleExplain';
import { Input } from '@/components/ui/Input';

type Props = {
  durationDays: string;
  onDurationDaysChange: (value: string) => void;
  cliffDays: string;
  onCliffDaysChange: (value: string) => void;
  initialUnlockPct: string;
  onInitialUnlockPctChange: (value: string) => void;
  releaseIntervalSecs: number;
  onReleaseIntervalSecsChange: (value: number) => void;
  showDescription?: boolean;
  className?: string;
};

export function VestingScheduleFields({
  durationDays,
  onDurationDaysChange,
  cliffDays,
  onCliffDaysChange,
  initialUnlockPct,
  onInitialUnlockPctChange,
  releaseIntervalSecs,
  onReleaseIntervalSecsChange,
  showDescription = true,
  className,
}: Props) {
  return (
    <div className={className}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Duration (days)"
          inputMode="numeric"
          value={durationDays}
          onChange={(e) => onDurationDaysChange(e.target.value)}
        />
        <Input
          label="Cliff (days)"
          inputMode="numeric"
          value={cliffDays}
          onChange={(e) => onCliffDaysChange(e.target.value)}
          hint={CLIFF_FIELD_HINT}
        />
        <Input
          label="Initial unlock (%)"
          inputMode="numeric"
          value={initialUnlockPct}
          onChange={(e) => onInitialUnlockPctChange(e.target.value)}
          hint={INITIAL_UNLOCK_HINT}
        />
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
            Unlock cadence
          </span>
          <select
            className="w-full border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-2.5 text-sm"
            value={releaseIntervalSecs}
            onChange={(e) => onReleaseIntervalSecsChange(Number(e.target.value))}
          >
            {RELEASE_INTERVAL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <span className="mt-1.5 block text-xs text-[var(--color-text-tertiary)]">
            Use continuous for smooth unlocks during the day. Daily steps only add more at each
            midnight (UTC).
          </span>
        </label>
      </div>
      {showDescription ? (
        <p className="mt-3 text-sm text-[var(--color-text-secondary)]">
          {describeCliffScenario({
            durationDays: Number(durationDays || 0),
            cliffDays: Number(cliffDays || 0),
            initialUnlockPct: Number(initialUnlockPct || 0),
          })}
        </p>
      ) : null}
    </div>
  );
}
