import { useQuery } from '@tanstack/react-query';
import type { Address } from 'viem';
import { resolveCampaignTokenSymbol } from '@/lib/supabase/claimsRepository';
import { isSupabaseConfigured } from '@/lib/supabase/config';

/** Resolve token_symbol from campaigns via airdrop (campaign) address. */
export function useCampaignTokenSymbol(
  airdropAddress: Address | undefined,
  recipientAddress: Address | undefined,
) {
  return useQuery({
    queryKey: ['confidrop', 'campaign-token', airdropAddress, recipientAddress],
    enabled: Boolean(airdropAddress) && isSupabaseConfigured(),
    staleTime: 60_000,
    queryFn: async () => {
      if (!airdropAddress) return null;
      return resolveCampaignTokenSymbol(airdropAddress, recipientAddress);
    },
  });
}
