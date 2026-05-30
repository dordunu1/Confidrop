import { sepolia } from 'viem/chains';

export const SEPOLIA_CHAIN_ID = sepolia.id;

const DEFAULT_SEPOLIA_RPC = 'https://ethereum-sepolia-rpc.publicnode.com';

export function getRpcUrlForChainId(chainId: number): string {
  if (chainId === SEPOLIA_CHAIN_ID) {
    const env = import.meta.env.VITE_SEPOLIA_RPC_URL;
    return typeof env === 'string' && env.trim() ? env.trim() : DEFAULT_SEPOLIA_RPC;
  }
  return DEFAULT_SEPOLIA_RPC;
}

export function chainLabel(chainId: number): string {
  if (chainId === SEPOLIA_CHAIN_ID) return 'Sepolia';
  return `Chain ${chainId}`;
}
