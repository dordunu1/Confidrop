import type { Address } from 'viem';
import { SEPOLIA_CHAIN_ID } from './chains';

/** TokenOps factory / singleton addresses (Sepolia). */
export const TOKENOPS_CONTRACTS = {
  sepolia: {
    chainId: SEPOLIA_CHAIN_ID,
    confidentialAirdropFactory: '0xb0F59Eb4da1dE9cCAEEA9fbF162298E64E9d856b' as Address,
    disperseConfidential: '0x9695FFdD8223bEF6183A0fB78Bb2CA244CAce285' as Address,
    confidentialVestingFactory: '0xC060FB0618F236f1fCDeAAcD4E8F2CF3c731353c' as Address,
  },
} as const;

export { CONFIDENTIAL_DECIMALS } from './tokenDecimals';
