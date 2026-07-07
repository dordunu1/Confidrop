/** Resolve on-chain claim window from optional datetime-local values. */
export function resolveClaimWindowTimestamps(
  openDate: string,
  closeDate: string,
  nowSec = Math.floor(Date.now() / 1000),
): { startTimestamp: number; endTimestamp: number } {
  const startTimestamp = openDate
    ? Math.floor(new Date(openDate).getTime() / 1000)
    : nowSec + 60;

  let endTimestamp = closeDate
    ? Math.floor(new Date(closeDate).getTime() / 1000)
    : nowSec + 30 * 86400;

  if (endTimestamp <= nowSec || endTimestamp <= startTimestamp) {
    endTimestamp = Math.max(nowSec, startTimestamp) + 30 * 86400;
  }

  return { startTimestamp, endTimestamp };
}

export function claimWindowValidationWarning(
  openDate: string,
  closeDate: string,
  nowMs = Date.now(),
): string | null {
  const openMs = openDate ? new Date(openDate).getTime() : null;
  const closeMs = closeDate ? new Date(closeDate).getTime() : null;
  const closeInPast = closeMs !== null && closeMs <= nowMs;
  const closeBeforeOpen = closeMs !== null && openMs !== null && closeMs <= openMs;
  if (closeInPast) {
    return 'Expires date is in the past. It will fall back to a 30-day window from deploy time unless you fix it.';
  }
  if (closeBeforeOpen) {
    return 'Expires must be after Opens. It will fall back to a 30-day window from deploy time unless you fix it.';
  }
  return null;
}
