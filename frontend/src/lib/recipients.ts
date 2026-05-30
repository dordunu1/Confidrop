import { getAddress, isAddress } from 'viem';
import { parseTokenAmount } from './formatBalance';

export type RecipientRow = {
  address: `0x${string}`;
  amount: bigint;
  amountLabel: string;
};

function isHeaderLine(line: string): boolean {
  const lower = line.toLowerCase();
  return (
    (/address|wallet|recipient/.test(lower) && /amount|value|qty|quantity/.test(lower)) ||
    lower === 'address,amount' ||
    lower.startsWith('address,')
  );
}

export function parseRecipientsCsv(text: string, decimals: number): RecipientRow[] {
  const rows: RecipientRow[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const dataLines = lines.length > 0 && isHeaderLine(lines[0]!) ? lines.slice(1) : lines;

  for (const line of dataLines) {
    const parts = line.split(/[,;\t]/).map((p) => p.trim());
    if (parts.length < 2) continue;
    const [addrRaw, amountRaw] = parts;
    if (!addrRaw || !isAddress(addrRaw)) continue;
    const amount = parseTokenAmount(amountRaw ?? '', decimals);
    if (amount === null || amount <= 0n) continue;
    rows.push({
      address: getAddress(addrRaw),
      amount,
      amountLabel: amountRaw ?? '',
    });
  }
  return rows;
}

export function totalRecipientAmount(rows: RecipientRow[]): bigint {
  return rows.reduce((sum, r) => sum + r.amount, 0n);
}

export function randomUserSalt(): `0x${string}` {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}` as `0x${string}`;
}
