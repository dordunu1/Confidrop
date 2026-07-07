import { getAddress, isAddress } from 'viem';
import { parseTokenAmount } from './formatBalance';

export type RecipientRow = {
  address: `0x${string}`;
  amount: bigint;
  amountLabel: string;
};

export type RecipientPreviewStatus = 'ready' | 'error' | 'issued';

export type RecipientPreviewRow = {
  line: number;
  address?: `0x${string}`;
  amountLabel: string;
  amount?: bigint;
  status: RecipientPreviewStatus;
  message: string;
};

export type RecipientPreviewFilter = 'ready' | 'error' | 'issued' | 'all';

function isHeaderLine(line: string): boolean {
  const lower = line.toLowerCase();
  return (
    (/address|wallet|recipient/.test(lower) && /amount|value|qty|quantity/.test(lower)) ||
    lower === 'address,amount' ||
    lower.startsWith('address,')
  );
}

export function parseRecipientsPreview(
  text: string,
  decimals: number,
  options?: { issuedAddresses?: ReadonlySet<string> },
): RecipientPreviewRow[] {
  const issued = options?.issuedAddresses;
  const seen = new Set<string>();
  const preview: RecipientPreviewRow[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const hasHeader = lines.length > 0 && isHeaderLine(lines[0]!);
  const dataLines = hasHeader ? lines.slice(1) : lines;

  dataLines.forEach((line, index) => {
    const lineNo = hasHeader ? index + 2 : index + 1;
    const parts = line.split(/[,;\t]/).map((p) => p.trim());
    const addrRaw = parts[0] ?? '';
    const amountRaw = parts[1] ?? '';

    if (parts.length < 2) {
      preview.push({
        line: lineNo,
        amountLabel: amountRaw,
        status: 'error',
        message: 'Need address and amount',
      });
      return;
    }

    if (!addrRaw || !isAddress(addrRaw)) {
      preview.push({
        line: lineNo,
        amountLabel: amountRaw,
        status: 'error',
        message: 'Invalid address',
      });
      return;
    }

    const address = getAddress(addrRaw);
    const addressKey = address.toLowerCase();

    if (seen.has(addressKey)) {
      preview.push({
        line: lineNo,
        address,
        amountLabel: amountRaw,
        status: 'error',
        message: 'Duplicate address',
      });
      return;
    }
    seen.add(addressKey);

    const amount = parseTokenAmount(amountRaw, decimals);
    if (amount === null || amount <= 0n) {
      preview.push({
        line: lineNo,
        address,
        amountLabel: amountRaw,
        status: 'error',
        message: 'Invalid amount',
      });
      return;
    }

    if (issued?.has(addressKey)) {
      preview.push({
        line: lineNo,
        address,
        amountLabel: amountRaw,
        amount,
        status: 'issued',
        message: 'Already issued',
      });
      return;
    }

    preview.push({
      line: lineNo,
      address,
      amountLabel: amountRaw,
      amount,
      status: 'ready',
      message: 'Ready',
    });
  });

  return preview;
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
