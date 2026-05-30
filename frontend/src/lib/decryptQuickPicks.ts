import { getAddress } from 'viem';
import officialSepolia from '../../../config/official-sepolia.json';
import { pairsForChain } from './registryConfig';
import { shieldedLabel } from './tokenLabels';
import { iconSlugForPair } from './tokenIcons';

export type DecryptQuickPick = {
  label: string;
  address: `0x${string}`;
  chainId: number;
  hint?: string;
  iconSlug: string;
};

export function quickPicksForChain(chainId: number): DecryptQuickPick[] {
  return pairsForChain(chainId).map((p) => ({
    label: shieldedLabel(p),
    address: p.confidential,
    chainId: p.chainId,
    hint: p.isMock ? 'Sepolia · mock pair' : 'Sepolia · official',
    iconSlug: iconSlugForPair(p),
  }));
}

export const DEFAULT_CZAMA_CONFIDENTIAL = getAddress(
  officialSepolia.pairs.find((p) => p.symbol === 'cZAMAMock')!.confidential,
);
