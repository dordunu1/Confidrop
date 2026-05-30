import * as XLSX from 'xlsx';
import type { RecipientRow } from './recipients';
import { parseRecipientsCsv } from './recipients';

const ACCEPTED_EXTENSIONS = new Set(['csv', 'txt', 'xls', 'xlsx']);

function extensionOf(filename: string): string {
  const parts = filename.split('.');
  return (parts.length > 1 ? parts.pop()! : '').toLowerCase();
}

/** Turn sheet rows into address,amount lines (header-aware). */
function tableToCsvText(rows: unknown[][]): string {
  if (!rows.length) return '';

  const asStrings = rows.map((row) =>
    row.map((cell) => {
      if (cell == null) return '';
      return String(cell).trim();
    }),
  );

  let startIdx = 0;
  let addrCol = 0;
  let amountCol = 1;

  const header = asStrings[0]!;
  const addrIdx = header.findIndex((h) => /^(address|wallet|recipient|to|eth_address)$/i.test(h));
  const amtIdx = header.findIndex((h) => /^(amount|value|qty|quantity|tokens?)$/i.test(h));

  if (addrIdx >= 0 && amtIdx >= 0) {
    startIdx = 1;
    addrCol = addrIdx;
    amountCol = amtIdx;
  }

  const lines: string[] = [];
  for (let i = startIdx; i < asStrings.length; i++) {
    const row = asStrings[i]!;
    const addr = row[addrCol] ?? '';
    const amt = row[amountCol] ?? '';
    if (!addr || !amt) continue;
    if (/^0x[a-fA-F0-9]{40}$/.test(addr) || addr.startsWith('0x')) {
      lines.push(`${addr},${amt}`);
    }
  }

  return lines.join('\n');
}

export async function readRecipientsFile(file: File): Promise<string> {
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
  if (!sheetName) {
    throw new Error('The spreadsheet has no sheets.');
  }

  const sheet = workbook.Sheets[sheetName]!;
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  }) as unknown[][];

  const text = tableToCsvText(rows);
  if (!text.trim()) {
    throw new Error('No address and amount rows found. Use columns like address, amount.');
  }

  return text;
}

export async function parseRecipientsFile(
  file: File,
  decimals: number,
): Promise<RecipientRow[]> {
  const text = await readRecipientsFile(file);
  return parseRecipientsCsv(text, decimals);
}

export function recipientsToCsvText(rows: RecipientRow[]): string {
  return rows.map((r) => `${r.address},${r.amountLabel}`).join('\n');
}
