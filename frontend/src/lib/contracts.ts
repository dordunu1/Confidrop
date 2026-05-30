import type { Address } from 'viem';
import { SEPOLIA_CHAIN_ID } from './chains';

/** TokenOps pre-deployed Sepolia contracts. Confidential token comes from registry selection. */
export const TOKENOPS_CONTRACTS = {
  sepolia: {
    chainId: SEPOLIA_CHAIN_ID,
    confidentialAirdropFactory: '0xbE6A3B78B36684fFee48De77d47Bc3393F5Acd4c' as Address,
    disperseConfidential: '0x710dD9885Cc9986EfD234E7719483147a6d8DBb4' as Address,
    confidentialVestingFactory: '0xA87701CE9A52D43681600583a99c85b50DbE3150' as Address,
  },
} as const;

export { CONFIDENTIAL_DECIMALS } from './tokenDecimals';
