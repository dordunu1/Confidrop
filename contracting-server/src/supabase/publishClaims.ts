import { createClient } from '@supabase/supabase-js';
import type { Address } from 'viem';
import type { IssuedClaimResult, ServerEnv } from '../env.js';

type PublishClaimInput = {
  recipient: Address;
  encryptedInput: { handle: `0x${string}`; inputProof: `0x${string}` };
  signature: `0x${string}`;
};

export async function publishCampaignClaimsServer(
  env: ServerEnv,
  params: {
    airdropAddress: Address;
    chainId: number;
    tokenSymbol?: string;
    operatorAddress?: Address;
    claims: PublishClaimInput[];
  },
): Promise<number> {
  const supabase = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const payload = params.claims.map((c) => ({
    recipient: c.recipient,
    encryptedInput: c.encryptedInput,
    signature: c.signature,
  }));

  if (env.supabasePublishKey) {
    const { data, error } = await supabase.rpc('publish_campaign_claims', {
      p_publish_key: env.supabasePublishKey,
      p_airdrop_address: params.airdropAddress,
      p_chain_id: params.chainId,
      p_token_symbol: params.tokenSymbol ?? null,
      p_claims: payload,
      p_admin_address: params.operatorAddress ?? null,
    });

    if (error) {
      throw new Error(error.message);
    }

    return typeof data === 'number' ? data : Number(data);
  }

  const { data: campaign, error: campaignError } = await supabase
    .from('campaigns')
    .upsert(
      {
        chain_id: params.chainId,
        airdrop_address: params.airdropAddress.toLowerCase(),
        token_symbol: params.tokenSymbol ?? null,
        admin_address: params.operatorAddress?.toLowerCase() ?? null,
      },
      { onConflict: 'chain_id,airdrop_address' },
    )
    .select('id')
    .single();

  if (campaignError || !campaign?.id) {
    throw new Error(campaignError?.message ?? 'Failed to upsert campaign');
  }

  const rows = params.claims.map((c) => ({
    campaign_id: campaign.id,
    airdrop_address: params.airdropAddress.toLowerCase(),
    recipient_address: c.recipient.toLowerCase(),
    encrypted_handle: c.encryptedInput.handle,
    input_proof: c.encryptedInput.inputProof,
    signature: c.signature,
  }));

  const { error: claimsError } = await supabase.from('claims').upsert(rows, {
    onConflict: 'airdrop_address,recipient_address,encrypted_handle',
  });

  if (claimsError) {
    throw new Error(claimsError.message);
  }

  return rows.length;
}

export type { PublishClaimInput };
