import { createClient } from '@supabase/supabase-js';
import type { Hex } from 'viem';
import type { Address } from 'viem';
import type { ServerEnv } from '../env.js';

function supabaseAdmin(env: ServerEnv) {
  return createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function recordCampaignClaimWindowExtend(
  env: ServerEnv,
  params: {
    airdropAddress: Address;
    newEndTime: number;
    txHash: Hex;
  },
): Promise<void> {
  const supabase = supabaseAdmin(env);
  const claimWindowEndAt = new Date(params.newEndTime * 1000).toISOString();

  const { error } = await supabase
    .from('campaigns')
    .update({
      claim_window_end_at: claimWindowEndAt,
      extend_tx_hash: params.txHash,
    })
    .eq('airdrop_address', params.airdropAddress.toLowerCase());

  if (error) {
    throw new Error(error.message);
  }
}
