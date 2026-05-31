import * as XLSX from 'xlsx';
import type { VestingScheduleDefaults } from '@/lib/vestingBatch';
import { parseVestingBatchCsv } from '@/lib/vestingBatch';

const ACCEPTED_EXTENSIONS = new Set(['csv', 'txt', 'xls', 'xlsx']);

function extensionOf(filename: string): string {
  const parts = filename.split('.');
  return (parts.length > 1 ? parts.pop()! : '').toLowerCase();
}

/** Map spreadsheet rows to vesting batch CSV lines (header-aware, optional schedule columns). */
function tableToVestingBatchText(rows: unknown[][]): string {
  if (!rows.length) return '';

  const asStrings = rows.map((row) =>
    row.map((cell) => (cell == null ? '' : String(cell).trim())),
  );

  const header = asStrings[0]!.map((h) => h.toLowerCase());
  const addrIdx = header.findIndex((h) => /^(address|wallet|recipient|to)$/.test(h));
  const amtIdx = header.findIndex((h) => /^(amount|value|qty|quantity|tokens?)$/.test(h));

  let startIdx = 0;
  let addrCol = 0;
  let amtCol = 1;
  let durationCol: number | undefined;
  let cliffCol: number | undefined;
  let initialCol: number | undefined;
  let cadenceCol: number | undefined;
  let nameCol: number | undefined;
  let roleCol: number | undefined;

  if (addrIdx >= 0 && amtIdx >= 0) {
    startIdx = 1;
    addrCol = addrIdx;
    amtCol = amtIdx;
    nameCol = header.findIndex((h) =>
      /^(member_name|name|team_member|recipient_name|full_name)$/.test(h),
    );
    roleCol = header.findIndex((h) =>
      /^(member_role|role|title|position|job_title)$/.test(h),
    );
    durationCol = header.findIndex((h) => /^(duration_days|duration|vesting_days|days)$/.test(h));
    cliffCol = header.findIndex((h) => /^(cliff_days|cliff)$/.test(h));
    initialCol = header.findIndex((h) =>
      /^(initial_pct|initial_unlock|initial|initial_percent)$/.test(h),
    );
    cadenceCol = header.findIndex((h) =>
      /^(cadence|release_interval|unlock_cadence|interval)$/.test(h),
    );
    if (nameCol < 0) nameCol = undefined;
    if (roleCol < 0) roleCol = undefined;
    if (durationCol < 0) durationCol = undefined;
    if (cliffCol < 0) cliffCol = undefined;
    if (initialCol < 0) initialCol = undefined;
    if (cadenceCol < 0) cadenceCol = undefined;
  }

  const lines: string[] = [];
  const hasScheduleCols =
    durationCol != null || cliffCol != null || initialCol != null || cadenceCol != null;
  const hasMemberCols = nameCol != null || roleCol != null;

  if (startIdx === 1 && (hasScheduleCols || hasMemberCols)) {
    const headerCells: string[] = [];
    if (nameCol != null) headerCells.push('member_name');
    if (roleCol != null) headerCells.push('member_role');
    headerCells.push('address', 'amount');
    if (durationCol != null) headerCells.push('duration_days');
    if (cliffCol != null) headerCells.push('cliff_days');
    if (initialCol != null) headerCells.push('initial_pct');
    if (cadenceCol != null) headerCells.push('cadence');
    lines.push(headerCells.join(','));
  }

  for (let i = startIdx; i < asStrings.length; i++) {
    const row = asStrings[i]!;
    const addr = row[addrCol] ?? '';
    const amt = row[amtCol] ?? '';
    if (!addr || !amt) continue;
    const cells: string[] = [];
    if (nameCol != null) cells.push(row[nameCol] ?? '');
    if (roleCol != null) cells.push(row[roleCol] ?? '');
    cells.push(addr, amt);
    if (durationCol != null) cells.push(row[durationCol] ?? '');
    if (cliffCol != null) cells.push(row[cliffCol] ?? '');
    if (initialCol != null) cells.push(row[initialCol] ?? '');
    if (cadenceCol != null) cells.push(row[cadenceCol] ?? '');
    lines.push(cells.join(','));
  }

  return lines.join('\n');
}

async function readVestingBatchFile(file: File): Promise<string> {
  const ext = extensionOf(file.name);
  if (!ACCEPTED_EXTENSIONS.has(ext)) {
    throw new Error('Use a .csv, .xls, or .xlsx file.');
  }

  if (ext === 'csv' || ext === 'txt') {
    return file.text();
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error('The spreadsheet has no sheets.');

  const sheet = workbook.Sheets[sheetName]!;
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  }) as unknown[][];

  const text = tableToVestingBatchText(rows);
  if (!text.trim()) {
    throw new Error('No valid rows found. Use address and amount columns at minimum.');
  }
  return text;
}

export async function readVestingBatchFileText(file: File): Promise<string> {
  return readVestingBatchFile(file);
}

export async function parseVestingBatchFile(
  file: File,
  decimals: number,
  defaults: VestingScheduleDefaults,
) {
  const text = await readVestingBatchFile(file);
  return parseVestingBatchCsv(text, decimals, defaults);
}
