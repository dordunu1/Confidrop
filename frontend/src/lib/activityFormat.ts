import { SEPOLIA_CHAIN_ID } from '@/lib/chains';
import { SEPOLIA_BLOCKSCOUT_URL } from '@/lib/externalLinks';

export function sepoliaTxUrl(hash: string): string {
  return `${SEPOLIA_BLOCKSCOUT_URL}/tx/${hash}`;
}

export function sepoliaAddressUrl(address: string): string {
  return `${SEPOLIA_BLOCKSCOUT_URL}/address/${address}`;
}

export function formatActivityDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

/** Short label for admin history tables, e.g. "Jun 6". */
export function formatActivityDateShort(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function activityReferenceLabel(row: {
  claimType: 'airdrop' | 'vesting';
  airdropAddress?: string;
  managerAddress?: string;
  vestingId?: string;
}): string {
  if (row.claimType === 'airdrop' && row.airdropAddress) {
    return row.airdropAddress;
  }
  if (row.claimType === 'vesting' && row.vestingId) {
    return row.vestingId;
  }
  if (row.managerAddress) return row.managerAddress;
  return '—';
}

export const ACTIVITY_CHAIN_ID = SEPOLIA_CHAIN_ID;
