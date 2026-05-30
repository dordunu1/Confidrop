import type { QueryClient } from '@tanstack/react-query';
import type { Hash, PublicClient } from 'viem';

function shouldRefreshBalanceQuery(queryKey: readonly unknown[]): boolean {
  const blob = JSON.stringify(queryKey).toLowerCase();
  return (
    blob.includes('readcontract') ||
    blob.includes('balance') ||
    blob.includes('allowance') ||
    blob.includes('confidential')
  );
}

export async function refreshBalances(queryClient: QueryClient): Promise<void> {
  await queryClient.invalidateQueries({
    predicate: (q) => shouldRefreshBalanceQuery(q.queryKey),
  });
  await queryClient.refetchQueries({
    predicate: (q) => shouldRefreshBalanceQuery(q.queryKey),
    type: 'active',
  });
}

export async function waitForReceiptAndRefreshBalances(
  publicClient: PublicClient,
  queryClient: QueryClient,
  hash: Hash,
): Promise<void> {
  await publicClient.waitForTransactionReceipt({ hash });
  await refreshBalances(queryClient);
}
