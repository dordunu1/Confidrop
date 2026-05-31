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
