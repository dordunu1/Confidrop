import { useMemo } from 'react';
import { type Address, erc20Abi, getAddress } from 'viem';
import { useReadContract } from 'wagmi';
import { SEPOLIA_CHAIN_ID } from '@/lib/chains';
import { pairsForChain, type RegistryPairRow } from '@/lib/registryConfig';
import { shieldedLabel } from '@/lib/tokenLabels';

const AIRDROP_TOKEN_ABI = [
  {
    type: 'function',
    name: 'token',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'address' }],
  },
] as const;

/** Resolve confidential token for an airdrop clone (on-chain + registry). */
export function useAirdropTokenMeta(
  airdropAddress: Address | undefined,
  fallbackSymbol?: string,
) {
  const { data: tokenOnChain, isLoading: tokenLoading } = useReadContract({
    address: airdropAddress,
    abi: AIRDROP_TOKEN_ABI,
    functionName: 'token',
    query: { enabled: Boolean(airdropAddress) },
  });

  const tokenAddress = useMemo(() => {
    if (!tokenOnChain) return undefined;
    return getAddress(tokenOnChain);
  }, [tokenOnChain]);

  const registryPair: RegistryPairRow | null = useMemo(() => {
    if (!tokenAddress) return null;
    return (
      pairsForChain(SEPOLIA_CHAIN_ID).find(
        (p) => p.confidential.toLowerCase() === tokenAddress.toLowerCase(),
      ) ?? null
    );
  }, [tokenAddress]);

  const { data: onChainSymbol, isLoading: symbolLoading } = useReadContract({
    address: tokenAddress,
    abi: erc20Abi,
    functionName: 'symbol',
    query: { enabled: Boolean(tokenAddress) && !registryPair && !fallbackSymbol },
  });

  const symbol =
    fallbackSymbol ?? registryPair?.symbol ?? (typeof onChainSymbol === 'string' ? onChainSymbol : undefined);

  const label = registryPair
    ? shieldedLabel(registryPair)
    : symbol
      ? symbol
      : undefined;

  return {
    tokenAddress,
    symbol,
    label,
    registryPair,
    isLoading: tokenLoading || symbolLoading,
  };
}
