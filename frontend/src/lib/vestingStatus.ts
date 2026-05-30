/** Vesting schedule phase from on-chain timestamps (seconds). */
export function vestingPhase(info: {
  startTimestamp: number;
  endTimestamp: number;
}): 'pending' | 'active' | 'ended' {
  const now = Math.floor(Date.now() / 1000);
  if (now < info.startTimestamp) return 'pending';
  if (now >= info.endTimestamp) return 'ended';
  return 'active';
}

export function vestingPhaseLabel(phase: ReturnType<typeof vestingPhase>): string {
  switch (phase) {
    case 'pending':
      return 'Not started';
    case 'active':
      return 'Active vesting';
    case 'ended':
      return 'Vesting ended';
  }
}
