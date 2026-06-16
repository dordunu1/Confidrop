import { createClient } from '@supabase/supabase-js';
import { getAddress, type Address, type Hex } from 'viem';
import type { ServerEnv } from '../env.js';

export type CampaignWithdrawRecord = {
  hasWithdrawn: boolean;
  recipientAddress?: Address;
  txHash?: Hex;
  withdrawnAt?: string;
};

function supabaseAdmin(env: ServerEnv) {
  return createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getCampaignWithdrawRecord(
  env: ServerEnv,
  airdropAddress: Address,
): Promise<CampaignWithdrawRecord> {
  const supabase = supabaseAdmin(env);
  const { data, error } = await supabase
    .from('campaigns')
    .select('withdrawn_at, withdrawn_to, withdraw_tx_hash')
    .eq('airdrop_address', airdropAddress.toLowerCase())
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data?.withdrawn_at) {
    return { hasWithdrawn: false };
  }

  const record: CampaignWithdrawRecord = {
    hasWithdrawn: true,
    withdrawnAt: data.withdrawn_at,
  };

  if (data.withdrawn_to) {
    try {
      record.recipientAddress = getAddress(data.withdrawn_to);
    } catch {
      // ignore invalid stored address
    }
  }

  if (data.withdraw_tx_hash) {
    record.txHash = data.withdraw_tx_hash as Hex;
  }

  return record;
}

export async function recordCampaignWithdraw(
  env: ServerEnv,
  params: {
    airdropAddress: Address;
    chainId: number;
    recipientAddress: Address;
    txHash: Hex;
  },
): Promise<void> {
  const supabase = supabaseAdmin(env);
  const now = new Date().toISOString();

  const { data: updated, error: updateError } = await supabase
    .from('campaigns')
    .update({
      withdrawn_at: now,
      withdrawn_to: params.recipientAddress.toLowerCase(),
      withdraw_tx_hash: params.txHash,
    })
    .eq('airdrop_address', params.airdropAddress.toLowerCase())
    .is('withdrawn_at', null)
    .select('id');

  if (updateError) {
    throw new Error(updateError.message);
  }

  if (updated && updated.length > 0) {
    return;
  }

  const { error: upsertError } = await supabase.from('campaigns').upsert(
    {
      chain_id: params.chainId,
      airdrop_address: params.airdropAddress.toLowerCase(),
      withdrawn_at: now,
      withdrawn_to: params.recipientAddress.toLowerCase(),
      withdraw_tx_hash: params.txHash,
    },
    { onConflict: 'chain_id,airdrop_address' },
  );

  if (upsertError) {
    throw new Error(upsertError.message);
  }
}
