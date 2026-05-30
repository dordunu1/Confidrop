import { useEffect, useMemo, useState } from 'react';
import { useChainId } from 'wagmi';
import { useQueryClient } from '@tanstack/react-query';
import { useTokenPairsRegistry, zamaQueryKeys } from '@zama-fhe/react-sdk';
import { getAddress, type Address } from 'viem';
import { pairsForChain, type RegistryPairRow } from '@/lib/registryConfig';
import { shieldedLabel } from '@/lib/tokenLabels';

function mergePairs(onchain: RegistryPairRow[], staticRows: RegistryPairRow[]): RegistryPairRow[] {
  const byConf = new Map<string, RegistryPairRow>();
  for (const row of staticRows) {
    byConf.set(row.confidential.toLowerCase(), row);
  }
  for (const row of onchain) {
    const key = row.confidential.toLowerCase();
    const prev = byConf.get(key);
    byConf.set(
      key,
      prev
        ? { ...prev, ...row, underlyingMint: prev.underlyingMint, isMock: prev.isMock, source: 'onchain' }
        : row,
    );
  }
  return [...byConf.values()].sort((a, b) => shieldedLabel(a).localeCompare(shieldedLabel(b)));
}

function mapOnchainPairs(
  registryPairs: readonly {
    tokenAddress: Address;
    confidentialTokenAddress: Address;
  }[],
  staticRows: RegistryPairRow[],
  chainId: number,
): RegistryPairRow[] {
  const staticByConf = new Map(
    staticRows.map((s) => [s.confidential.toLowerCase(), s] as const),
  );

  const rows: RegistryPairRow[] = [];
  for (const p of registryPairs) {
    const confidential = getAddress(p.confidentialTokenAddress);
    const staticMeta = staticByConf.get(confidential.toLowerCase());

    rows.push({
      name: staticMeta?.name ?? 'Confidential token',
      symbol: staticMeta?.symbol ?? shortenSymbol(confidential),
      confidential,
      underlying: getAddress(p.tokenAddress),
      isMock: staticMeta?.isMock ?? false,
      underlyingMint: staticMeta?.underlyingMint ?? 'restricted',
      chainId,
      source: 'onchain',
    });
  }
  return rows;
}

export function useMergedRegistryPairs() {
  const chainId = useChainId();
  const queryClient = useQueryClient();
  const staticRows = useMemo(() => pairsForChain(chainId), [chainId]);
  const [onchainReadyChain, setOnchainReadyChain] = useState<number | null>(chainId);

  const { data: registryPairs, isFetching, error, refetch } = useTokenPairsRegistry();

  useEffect(() => {
    setOnchainReadyChain(null);
    queryClient.removeQueries({ queryKey: zamaQueryKeys.wrappersRegistry.all });
    void refetch();
  }, [chainId, queryClient, refetch]);

  useEffect(() => {
    if (!isFetching) {
      setOnchainReadyChain(chainId);
    }
  }, [chainId, isFetching]);

  const onchainApplies =
    onchainReadyChain === chainId && Boolean(registryPairs) && !isFetching;

  const pairs = useMemo(() => {
    if (!onchainApplies || !registryPairs) {
      return staticRows;
    }
    const onchain = mapOnchainPairs(registryPairs, staticRows, chainId);
    if (onchain.length === 0) return staticRows;
    return mergePairs(onchain, staticRows);
  }, [onchainApplies, registryPairs, staticRows, chainId]);

  const registryError = error && staticRows.length === 0 ? error : undefined;

  return {
    pairs,
    isLoading: isFetching && staticRows.length === 0,
    error: registryError,
    refetch,
    chainId,
    isRegistrySyncing: isFetching,
  };
}

function shortenSymbol(addr: Address): string {
  return `c…${addr.slice(-4)}`;
}
