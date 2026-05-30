import type { QueryClient } from '@tanstack/react-query';
import { FHE_DISPERSE_KEY, FHE_DISPERSE_NAMESPACE } from '@tokenops/sdk/fhe-disperse/react';

/** SDK mutations do not invalidate reads — refetch all disperse hooks after writes. */
export async function invalidateDisperseQueries(queryClient: QueryClient): Promise<void> {
  await queryClient.invalidateQueries({
    queryKey: [FHE_DISPERSE_KEY, FHE_DISPERSE_NAMESPACE],
  });
  await queryClient.refetchQueries({
    queryKey: [FHE_DISPERSE_KEY, FHE_DISPERSE_NAMESPACE],
    type: 'active',
  });
}
