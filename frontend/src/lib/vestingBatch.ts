import { getAddress, isAddress } from 'viem';
import type { VestingParams } from '@tokenops/sdk/fhe-vesting';
import { parseTokenAmount, formatBalanceDisplay } from '@/lib/formatBalance';
import { parseReleaseInterval } from '@/lib/vestingScheduleExplain';
import { buildVestingParams } from '@/lib/vestingEvents';
import { totalRecipientAmount, type RecipientRow } from '@/lib/recipients';

export type VestingBatchRow = RecipientRow & {
  memberName?: string;
  memberRole?: string;
  durationDays: number;
  cliffDays: number;
  initialUnlockPct: number;
  releaseIntervalSecs: number;
};

export type VestingScheduleDefaults = {
  durationDays: number;
  cliffDays: number;
  initialUnlockPct: number;
  releaseIntervalSecs: number;
  startTimestamp: number;
  isRevocable: boolean;
};

type ColumnMap = {
  address: number;
  amount: number;
  name?: number;
  role?: number;
  duration?: number;
  cliff?: number;
  initial?: number;
  cadence?: number;
};

function splitLine(line: string): string[] {
  return line.split(/[,;\t]/).map((p) => p.trim());
}

function isVestingHeaderLine(parts: string[]): boolean {
  const lower = parts.map((p) => p.toLowerCase()).join(',');
  return (
    /address|wallet|recipient/.test(lower) &&
    /amount|value|qty/.test(lower)
  );
}

function mapHeaderColumns(parts: string[]): ColumnMap | null {
  const header = parts.map((h) => h.toLowerCase());
  const address = header.findIndex((h) => /^(address|wallet|recipient|to)$/.test(h));
  const amount = header.findIndex((h) => /^(amount|value|qty|quantity|tokens?)$/.test(h));
  if (address < 0 || amount < 0) return null;

  const duration = header.findIndex((h) =>
    /^(duration_days|duration|vesting_days|days)$/.test(h),
  );
  const cliff = header.findIndex((h) => /^(cliff_days|cliff)$/.test(h));
  const initial = header.findIndex((h) =>
    /^(initial_pct|initial_unlock|initial|initial_percent)$/.test(h),
  );
  const cadence = header.findIndex((h) =>
    /^(cadence|release_interval|unlock_cadence|interval)$/.test(h),
  );
  const name = header.findIndex((h) =>
    /^(member_name|name|team_member|recipient_name|full_name)$/.test(h),
  );
  const role = header.findIndex((h) =>
    /^(member_role|role|title|position|job_title)$/.test(h),
  );

  return {
    address,
    amount,
    name: name >= 0 ? name : undefined,
    role: role >= 0 ? role : undefined,
    duration: duration >= 0 ? duration : undefined,
    cliff: cliff >= 0 ? cliff : undefined,
    initial: initial >= 0 ? initial : undefined,
    cadence: cadence >= 0 ? cadence : undefined,
  };
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (raw == null || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

function parseInitialPct(raw: string | undefined, fallback: number): number {
  if (raw == null || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(100, Math.max(0, n));
}

function rowFromParts(
  parts: string[],
  cols: ColumnMap,
  decimals: number,
  defaults: VestingScheduleDefaults,
): VestingBatchRow | null {
  const addrRaw = parts[cols.address];
  const amountRaw = parts[cols.amount];
  if (!addrRaw || !isAddress(addrRaw)) return null;
  const amount = parseTokenAmount(amountRaw ?? '', decimals);
  if (amount === null || amount <= 0n) return null;

  const durationDays = parsePositiveInt(
    cols.duration != null ? parts[cols.duration] : undefined,
    defaults.durationDays,
  );
  const cliffDays = parsePositiveInt(
    cols.cliff != null ? parts[cols.cliff] : undefined,
    defaults.cliffDays,
  );
  const initialUnlockPct = parseInitialPct(
    cols.initial != null ? parts[cols.initial] : undefined,
    defaults.initialUnlockPct,
  );
  const cadenceRaw = cols.cadence != null ? parts[cols.cadence] : undefined;
  const parsedCadence = cadenceRaw ? parseReleaseInterval(cadenceRaw) : null;
  const releaseIntervalSecs = parsedCadence ?? defaults.releaseIntervalSecs;

  if (cliffDays > durationDays && durationDays > 0) return null;

  const memberNameRaw = cols.name != null ? parts[cols.name]?.trim() : '';
  const memberRoleRaw = cols.role != null ? parts[cols.role]?.trim() : '';

  const row: VestingBatchRow = {
    address: getAddress(addrRaw),
    amount,
    amountLabel: amountRaw ?? '',
    durationDays,
    cliffDays,
    initialUnlockPct,
    releaseIntervalSecs,
  };
  if (memberNameRaw) row.memberName = memberNameRaw;
  if (memberRoleRaw) row.memberRole = memberRoleRaw;
  return row;
}

export function parseVestingBatchCsv(
  text: string,
  decimals: number,
  defaults: VestingScheduleDefaults,
): { rows: VestingBatchRow[]; hasScheduleColumns: boolean } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return { rows: [], hasScheduleColumns: false };

  const firstParts = splitLine(lines[0]!);
  let cols: ColumnMap = { address: 0, amount: 1 };
  let startIdx = 0;
  let hasScheduleColumns = false;

  if (isVestingHeaderLine(firstParts)) {
    const mapped = mapHeaderColumns(firstParts);
    if (mapped) {
      cols = mapped;
      startIdx = 1;
      hasScheduleColumns =
        mapped.duration != null ||
        mapped.cliff != null ||
        mapped.initial != null ||
        mapped.cadence != null ||
        mapped.name != null ||
        mapped.role != null;
    }
  } else if (firstParts.length >= 6) {
    cols = { address: 0, amount: 1, duration: 2, cliff: 3, initial: 4, cadence: 5 };
    hasScheduleColumns = true;
  }

  const rows: VestingBatchRow[] = [];
  for (let i = startIdx; i < lines.length; i++) {
    const parts = splitLine(lines[i]!);
    if (!hasScheduleColumns && parts.length >= 6) {
      hasScheduleColumns = true;
      cols = { address: 0, amount: 1, duration: 2, cliff: 3, initial: 4, cadence: 5 };
    }
    const row = rowFromParts(parts, cols, decimals, defaults);
    if (row) rows.push(row);
  }
  return { rows, hasScheduleColumns };
}

/** True when imported rows differ in schedule fields (not just amount/recipient). */
export function rowsHaveDistinctSchedules(rows: VestingBatchRow[]): boolean {
  if (rows.length < 2) return false;
  const first = rows[0]!;
  return rows.some(
    (r) =>
      r.durationDays !== first.durationDays ||
      r.cliffDays !== first.cliffDays ||
      r.initialUnlockPct !== first.initialUnlockPct ||
      r.releaseIntervalSecs !== first.releaseIntervalSecs,
  );
}

export function vestingBatchToCsvText(rows: VestingBatchRow[], includeScheduleCols: boolean): string {
  const include =
    includeScheduleCols || rowsHaveDistinctSchedules(rows);
  if (!include) {
    return rows.map((r) => `${r.address},${r.amountLabel}`).join('\n');
  }
  return rows
    .map(
      (r) =>
        `${r.address},${r.amountLabel},${r.durationDays},${r.cliffDays},${r.initialUnlockPct},${r.releaseIntervalSecs === 0 ? 'continuous' : r.releaseIntervalSecs === 3600 ? 'hourly' : r.releaseIntervalSecs === 86400 ? 'daily' : r.releaseIntervalSecs}`,
    )
    .join('\n');
}

export function buildBatchCreateItems(
  rows: VestingBatchRow[],
  defaults: VestingScheduleDefaults,
): Array<{ params: VestingParams; amount: bigint }> {
  return rows.map((row) => ({
    params: buildVestingParams({
      recipient: row.address,
      startTimestamp: defaults.startTimestamp,
      durationDays: row.durationDays,
      cliffDays: row.cliffDays,
      releaseIntervalSecs: row.releaseIntervalSecs,
      initialUnlockBps: Math.min(
        10_000,
        Math.max(0, Math.round(row.initialUnlockPct * 100)),
      ),
      isRevocable: defaults.isRevocable,
    }),
    amount: row.amount,
  }));
}

export function chunkArray<T>(items: T[], size: number): T[][] {
  if (size <= 0) return [items];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function batchSummary(rows: VestingBatchRow[], decimals: number): string {
  const total = totalRecipientAmount(rows);
  return `${rows.length} recipient${rows.length === 1 ? '' : 's'} · ${formatBalanceDisplay(total, decimals)} total`;
}

export const VESTING_BATCH_CSV_HINT =
  'One row per recipient: address, amount. Optional member_name and member_role for team labels. With per-row schedules add duration_days, cliff_days, initial_pct, cadence (continuous, hourly, daily, or seconds).';

export const VESTING_BATCH_CSV_PLACEHOLDER =
  'member_name,member_role,address,amount,duration_days,cliff_days,initial_pct,cadence\nAlice,Engineer,0xabc…def,1000,365,90,10,continuous';
