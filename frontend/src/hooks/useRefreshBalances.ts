import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Hash, PublicClient } from 'viem';
import { refreshBalances, waitForReceiptAndRefreshBalances } from '@/lib/refreshBalances';

export function useRefreshBalances() {
  const queryClient = useQueryClient();

  const refresh = useCallback(() => refreshBalances(queryClient), [queryClient]);

  const waitForTxAndRefresh = useCallback(
    (publicClient: PublicClient, hash: Hash) =>
      waitForReceiptAndRefreshBalances(publicClient, queryClient, hash),
    [queryClient],
  );

  return { refresh, waitForTxAndRefresh };
}
