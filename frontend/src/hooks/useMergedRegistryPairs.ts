import { useEffect, useMemo, useState } from 'react';
import { useChainId } from 'wagmi';
import { useQueryClient } from '@tanstack/react-query';
import { useTokenPairsRegistry, zamaQueryKeys } from '@zama-fhe/react-sdk';
import { getAddress, type Address } from 'viem';
import { pairsForChain, type RegistryPairRow } from '@/lib/registryConfig';
import { shieldedLabel } from '@/lib/tokenLabels';
import { useOnchainTokenMetadata } from '@/hooks/useOnchainTokenMetadata';

function mergePairs(onchain: RegistryPairRow[], staticRows: RegistryPairRow[]): RegistryPairRow[] {
  const byConf = new Map<string, RegistryPairRow>();
  for (const row of staticRows) {
    byConf.set(row.confidential.toLowerCase(), row);
  }
  for (const row of onchain) {
    const key = row.confidential.toLowerCase();
    const prev = byConf.get(key);
    if (prev) {
      byConf.set(key, {
        ...prev,
        ...row,
        name: prev.name,
        symbol: prev.symbol,
        underlyingMint: prev.underlyingMint,
        isMock: prev.isMock,
        source: 'onchain',
      });
      continue;
    }
    byConf.set(key, row);
  }
  return [...byConf.values()].sort((a, b) => shieldedLabel(a).localeCompare(shieldedLabel(b)));
}

function mapOnchainPairs(
  registryPairs: readonly {
    tokenAddress: Address;
    confidentialTokenAddress: Address;
    isValid?: boolean;
  }[],
  staticRows: RegistryPairRow[],
  chainId: number,
): RegistryPairRow[] {
  const staticByConf = new Map(
    staticRows.map((s) => [s.confidential.toLowerCase(), s] as const),
  );

  const rows: RegistryPairRow[] = [];
  for (const p of registryPairs) {
    if (p.isValid === false) continue;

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

function applyOnchainMetadata(
  rows: RegistryPairRow[],
  staticRows: RegistryPairRow[],
  metadataByAddress: Map<string, { name: string; symbol: string; isMock: boolean }>,
): RegistryPairRow[] {
  const staticByConf = new Set(staticRows.map((s) => s.confidential.toLowerCase()));

  return rows.map((row) => {
    if (staticByConf.has(row.confidential.toLowerCase())) return row;
    const meta = metadataByAddress.get(row.confidential.toLowerCase());
    if (!meta) return row;

    return {
      ...row,
      name: meta.name,
      symbol: meta.symbol,
      isMock: meta.isMock,
    };
  });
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

  const rawOnchainRows = useMemo(() => {
    if (!onchainApplies || !registryPairs) return [];
    return mapOnchainPairs(registryPairs, staticRows, chainId);
  }, [onchainApplies, registryPairs, staticRows, chainId]);

  const metadataAddresses = useMemo(() => {
    const staticByConf = new Set(staticRows.map((s) => s.confidential.toLowerCase()));
    return rawOnchainRows
      .filter((row) => !staticByConf.has(row.confidential.toLowerCase()))
      .map((row) => row.confidential);
  }, [rawOnchainRows, staticRows]);

  const { metadataByAddress } = useOnchainTokenMetadata(
    metadataAddresses,
    chainId,
    onchainApplies && metadataAddresses.length > 0,
  );

  const pairs = useMemo(() => {
    if (!onchainApplies || !registryPairs) {
      return staticRows;
    }
    if (rawOnchainRows.length === 0) return staticRows;
    const onchain = applyOnchainMetadata(rawOnchainRows, staticRows, metadataByAddress);
    return mergePairs(onchain, staticRows);
  }, [onchainApplies, registryPairs, staticRows, rawOnchainRows, metadataByAddress]);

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
