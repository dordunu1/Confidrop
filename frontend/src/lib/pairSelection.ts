import type { RegistryPairRow } from './registryConfig';

export const PAIR_QUERY_KEY = 'token';

export function pairFromQuery(
  pairs: RegistryPairRow[],
  confidential: string | null,
): RegistryPairRow | null {
  if (!confidential) return pairs[0] ?? null;
  return (
    pairs.find((p) => p.confidential.toLowerCase() === confidential.toLowerCase()) ??
    pairs[0] ??
    null
  );
}
