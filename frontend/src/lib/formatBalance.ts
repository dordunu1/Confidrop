import { formatEther, formatUnits } from 'viem';

const balanceFormatter = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatBalanceDisplay(value: bigint, decimals: number): string {
  const n = Number(formatUnits(value, decimals));
  if (!Number.isFinite(n)) return '—';
  return balanceFormatter.format(n);
}

export function formatAmountForInput(value: bigint, decimals: number): string {
  const s = formatUnits(value, decimals);
  if (!s.includes('.')) return s;
  return s.replace(/\.?0+$/, '') || '0';
}

/** Human-readable ETH from wei (for disperse protocol fees, not gas estimates). */
export function formatEthWei(wei: bigint, maxFractionDigits = 4): string {
  const n = Number(formatEther(wei));
  if (!Number.isFinite(n)) return '—';
  if (n === 0) return '0';
  if (n < 0.0001) return formatEther(wei);
  return n.toLocaleString(undefined, { maximumFractionDigits: maxFractionDigits });
}

export function formatDisperseEthFee(wei: bigint, recipientCount: number): string {
  const total = `${formatEthWei(wei)} ETH`;
  if (recipientCount <= 0 || wei === 0n) return total;
  const per = wei / BigInt(recipientCount);
  return `${total} (${formatEthWei(per)} ETH × ${recipientCount} recipients)`;
}

/** BPS display for wallet-token-fee mode (fee amount already computed by SDK). */
export function formatDisperseTokenFee(
  feeAmount: bigint,
  decimals: number,
  tokenLabel: string,
  totalPayout: bigint,
): string {
  if (feeAmount === 0n) return `0 ${tokenLabel}`;
  const fee = formatBalanceDisplay(feeAmount, decimals);
  const payout = formatBalanceDisplay(totalPayout, decimals);
  return `${fee} ${tokenLabel} on ${payout} ${tokenLabel} payout`;
}

export function parseTokenAmount(input: string, decimals: number): bigint | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    const [whole, frac = ''] = trimmed.split('.');
    if (!/^\d+$/.test(whole) || (frac && !/^\d+$/.test(frac))) return null;
    const padded = `${whole}${frac.padEnd(decimals, '0').slice(0, decimals)}`;
    return BigInt(padded || '0');
  } catch {
    return null;
  }
}
