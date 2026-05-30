import { getAddress, type Address } from 'viem';
import officialSepolia from '../../../config/official-sepolia.json';
import { SEPOLIA_CHAIN_ID } from './chains';
import { CONFIDENTIAL_DECIMALS } from './tokenDecimals';

export type DistributionToken = {
  name: string;
  symbol: string;
  confidential: Address;
  underlying: Address;
  isMock: boolean;
  /** Confidential ERC-7984 side always uses 6 decimals for TokenOps amounts. */
  decimals: number;
  chainId: number;
};

const defaultPair =
  officialSepolia.pairs.find((p) => p.symbol === 'cZAMAMock') ?? officialSepolia.pairs[0]!;

/** Default ERC-7984 token when no ?token= query is set (cZAMAMock). */
export const DISTRIBUTION_TOKEN: DistributionToken = {
  name: defaultPair.name,
  symbol: defaultPair.symbol,
  confidential: getAddress(defaultPair.confidential),
  underlying: getAddress(defaultPair.underlying),
  isMock: defaultPair.isMock,
  decimals: CONFIDENTIAL_DECIMALS,
  chainId: officialSepolia.chainId ?? SEPOLIA_CHAIN_ID,
};

export function getDistributionTokenAddress(): Address {
  const env = import.meta.env.VITE_ERC7984_TOKEN_ADDRESS;
  if (typeof env === 'string' && env.startsWith('0x')) {
    return getAddress(env);
  }
  return DISTRIBUTION_TOKEN.confidential;
}
