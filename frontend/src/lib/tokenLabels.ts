import type { RegistryPairRow } from './registryConfig';
import { SEPOLIA_CHAIN_ID } from './chains';

function networkSuffix(chainId: number, isMock: boolean): string {
  if (isMock) return ' (Mock)';
  if (chainId === SEPOLIA_CHAIN_ID) return ' (Testnet)';
  return '';
}

export function shieldedLabel(pair: RegistryPairRow): string {
  const base = pair.symbol.replace(/Mock$/i, '');
  return `${base}${networkSuffix(pair.chainId, pair.isMock)}`;
}

export function unshieldedLabel(pair: RegistryPairRow): string {
  const ticker = pair.symbol.replace(/^c/i, '').replace(/Mock$/i, '');
  return `${ticker}${networkSuffix(pair.chainId, pair.isMock)}`;
}

export function tokenInitials(label: string): string {
  const t = label.replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (t.length <= 4) return t.toUpperCase();
  return t.slice(0, 2).toUpperCase();
}
