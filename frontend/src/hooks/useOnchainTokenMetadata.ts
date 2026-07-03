import { useMemo } from 'react';
import { erc20Abi, type Address } from 'viem';
import { useReadContracts } from 'wagmi';
import {
  configSymbolFromOnchain,
  isMockFromOnchainMetadata,
} from '@/lib/onchainTokenMetadata';

export type OnchainTokenMetadata = {
  name: string;
  symbol: string;
  isMock: boolean;
};

export function useOnchainTokenMetadata(
  addresses: Address[],
  chainId: number,
  enabled: boolean,
) {
  const uniqueAddresses = useMemo(
    () => [...new Set(addresses.map((a) => a.toLowerCase()))].map((a) => a as Address),
    [addresses],
  );

  const contracts = useMemo(
    () =>
      uniqueAddresses.flatMap((address) => [
        {
          address,
          abi: erc20Abi,
          functionName: 'name' as const,
          chainId,
        },
        {
          address,
          abi: erc20Abi,
          functionName: 'symbol' as const,
          chainId,
        },
      ]),
    [uniqueAddresses, chainId],
  );

  const { data, isPending, isFetching } = useReadContracts({
    contracts,
    query: { enabled: enabled && uniqueAddresses.length > 0 },
  });

  const metadataByAddress = useMemo(() => {
    const map = new Map<string, OnchainTokenMetadata>();
    uniqueAddresses.forEach((address, index) => {
      const nameResult = data?.[index * 2]?.result;
      const symbolResult = data?.[index * 2 + 1]?.result;
      if (typeof nameResult !== 'string' || typeof symbolResult !== 'string') return;

      map.set(address.toLowerCase(), {
        name: nameResult,
        symbol: configSymbolFromOnchain(symbolResult),
        isMock: isMockFromOnchainMetadata(nameResult, symbolResult),
      });
    });
    return map;
  }, [uniqueAddresses, data]);

  return {
    metadataByAddress,
    loading: isPending || isFetching,
  };
}
