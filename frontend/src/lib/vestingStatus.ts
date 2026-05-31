/** Vesting schedule phase from on-chain timestamps (seconds). */

export type VestingPhase = 'pending' | 'active' | 'ended' | 'revoked';

export function vestingPhase(info: {
  startTimestamp: number;
  endTimestamp: number;
  revokeTimestamp?: number;
}): VestingPhase {
  if (info.revokeTimestamp != null && info.revokeTimestamp > 0) return 'revoked';
  const now = Math.floor(Date.now() / 1000);
  if (now < info.startTimestamp) return 'pending';
  if (now >= info.endTimestamp) return 'ended';
  return 'active';
}

export function vestingPhaseLabel(phase: VestingPhase): string {
  switch (phase) {
    case 'pending':
      return 'Not started';
    case 'active':
      return 'Active';
    case 'ended':
      return 'Ended';
    case 'revoked':
      return 'Revoked';
  }
}

export function isVestingLive(phase: VestingPhase): boolean {
  return phase === 'pending' || phase === 'active';
}

export function formatScheduleDate(ts: number): string {
  return new Date(ts * 1000).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function formatInitialUnlockLabel(initialUnlockBps: number): string {
  if (initialUnlockBps <= 0) return 'None at start';
  const pct = initialUnlockBps / 100;
  const rounded = pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(2);
  return `${rounded}% claimable at start`;
}

export function formatCliffLabel(info: {
  startTimestamp: number;
  cliffReleaseTimestamp: number;
}): string {
  const cliffSecs = Math.max(0, info.cliffReleaseTimestamp - info.startTimestamp);
  if (cliffSecs <= 0) return 'No cliff';
  const days = Math.max(1, Math.round(cliffSecs / 86400));
  return `${days}-day cliff · unlocks ${formatScheduleDate(info.cliffReleaseTimestamp)}`;
}

export function formatVestingDurationDays(info: {
  startTimestamp: number;
  endTimestamp: number;
}): string {
  const days = Math.max(1, Math.round((info.endTimestamp - info.startTimestamp) / 86400));
  return `${days} days total`;
}
