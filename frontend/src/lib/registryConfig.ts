import { getAddress, type Address } from 'viem';
import officialSepolia from '../../../config/official-sepolia.json';
import type { UnderlyingMintPolicy } from './mintConfig';

export type RegistryPairRow = {
  name: string;
  symbol: string;
  confidential: Address;
  underlying: Address;
  isMock: boolean;
  underlyingMint: UnderlyingMintPolicy;
  chainId: number;
  source: 'onchain' | 'static' | 'custom';
};

type StaticFile = {
  chainId: number;
  registry?: string;
  pairs: Array<{
    name: string;
    symbol: string;
    confidential: string;
    underlying: string;
    isMock: boolean;
    underlyingMint?: UnderlyingMintPolicy;
  }>;
};

function fromStatic(file: StaticFile, source: 'static'): RegistryPairRow[] {
  return file.pairs.map((p) => ({
    name: p.name,
    symbol: p.symbol,
    confidential: getAddress(p.confidential),
    underlying: getAddress(p.underlying),
    isMock: p.isMock,
    underlyingMint: p.underlyingMint ?? (p.isMock ? 'public_1m' : 'restricted'),
    chainId: file.chainId,
    source,
  }));
}

export const STATIC_PAIRS_BY_CHAIN: Record<number, RegistryPairRow[]> = {
  [officialSepolia.chainId]: fromStatic(officialSepolia as StaticFile, 'static'),
};

export function pairsForChain(chainId: number): RegistryPairRow[] {
  return STATIC_PAIRS_BY_CHAIN[chainId] ?? [];
}

export const REGISTRY_ADDRESSES: Record<number, Address | undefined> = {
  [officialSepolia.chainId]: officialSepolia.registry
    ? getAddress(officialSepolia.registry)
    : undefined,
};

export const DEFAULT_PAIR_CONFIDENTIAL = getAddress(
  officialSepolia.pairs.find((p) => p.symbol === 'cZAMAMock')!.confidential,
);
