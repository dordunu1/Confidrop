import type { Address } from 'viem';
import type { ClaimPayload } from '@/lib/claimPayload';
import {
  fetchClaimForRecipient,
  resolveCampaignTokenSymbol,
  type StoredClaimRow,
} from '@/lib/supabase/claimsRepository';

export async function resolveCampaignClaimForWallet(
  airdropAddress: Address,
  wallet: Address,
  linkPayload?: ClaimPayload | null,
): Promise<{ claim: StoredClaimRow | null; tokenSymbol?: string }> {
  const tokenSymbol = (await resolveCampaignTokenSymbol(airdropAddress, wallet)) ?? undefined;
  const fromDb = await fetchClaimForRecipient(airdropAddress, wallet);
  if (fromDb) {
    return { claim: fromDb, tokenSymbol: fromDb.tokenSymbol ?? tokenSymbol };
  }

  if (linkPayload) {
    return {
      claim: {
        airdropAddress,
        recipient: wallet,
        tokenSymbol,
        payload: linkPayload,
      },
      tokenSymbol,
    };
  }

  return { claim: null, tokenSymbol };
}
