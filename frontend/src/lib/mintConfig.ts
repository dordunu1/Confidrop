import { parseUnits } from 'viem';
import type { RegistryPairRow } from './registryConfig';

export const MINT_AMOUNT_HUMAN = '10000';

export function mintAmountWei(decimals: number): bigint {
  return parseUnits(MINT_AMOUNT_HUMAN, decimals);
}

export type UnderlyingMintPolicy = 'public_1m' | 'restricted';

export function canMintUnderlying(pair: RegistryPairRow): boolean {
  if (pair.isMock) return true;
  return pair.underlyingMint === 'public_1m';
}
