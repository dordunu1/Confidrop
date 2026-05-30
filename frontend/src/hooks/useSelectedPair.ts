import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMergedRegistryPairs } from '@/hooks/useMergedRegistryPairs';
import { PAIR_QUERY_KEY, pairFromQuery } from '@/lib/pairSelection';
import type { RegistryPairRow } from '@/lib/registryConfig';

export function useSelectedPair() {
  const [params, setParams] = useSearchParams();
  const { pairs, isLoading, isRegistrySyncing } = useMergedRegistryPairs();

  const selected = useMemo(
    () => pairFromQuery(pairs, params.get(PAIR_QUERY_KEY)),
    [pairs, params],
  );

  const selectPair = (pair: RegistryPairRow) => {
    setParams({ [PAIR_QUERY_KEY]: pair.confidential });
  };

  const tokenQuery = selected?.confidential ?? null;

  return {
    pairs,
    selected,
    selectPair,
    tokenQuery,
    isLoading,
    isRegistrySyncing,
  };
}
