/** Plain-language helpers for vesting form fields (not legal advice). */

export const CLIFF_FIELD_HINT =
  'Days after start before the remaining tokens begin unlocking on a schedule. Until then, only the initial unlock % is available (if you set one).';

export const INITIAL_UNLOCK_HINT =
  'Percentage of the total that unlocks as soon as the schedule starts (and anytime before the cliff ends).';

export const RELEASE_INTERVAL_OPTIONS = [
  { value: 0, label: 'Continuous (smooth over time)' },
  { value: 3600, label: 'Hourly steps' },
  { value: 86400, label: 'Daily steps' },
] as const;

export function describeCliffScenario(args: {
  durationDays: number;
  cliffDays: number;
  initialUnlockPct: number;
}): string {
  const duration = Math.max(0, args.durationDays);
  const cliff = Math.max(0, args.cliffDays);
  const initial = Math.max(0, args.initialUnlockPct);

  if (cliff === 0) {
    if (initial > 0) {
      return `With cliff 0 and ${initial}% initial unlock: recipients can claim that ${initial}% right away; the rest unlocks gradually until day ${duration}.`;
    }
    return `With cliff 0: tokens unlock gradually from day 0 through day ${duration} (no waiting period).`;
  }

  if (cliff >= duration) {
    return `Cliff (${cliff} days) is not shorter than duration (${duration} days). Shorten cliff or lengthen duration.`;
  }

  if (initial > 0) {
    return `With a ${cliff}-day cliff on a ${duration}-day schedule: only ${initial}% is available for the first ${cliff} days; from day ${cliff} onward, the rest unlocks until day ${duration}.`;
  }

  return `With a ${cliff}-day cliff: nothing unlocks until day ${cliff}, then the full amount unlocks gradually until day ${duration}.`;
}
