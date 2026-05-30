import { getAddress, type Address } from 'viem';
import { SEPOLIA_CHAIN_ID } from '@/lib/chains';
import { getSupabaseClient } from './client';
import { getSupabasePublishKey } from './config';

export type StoredVestingRow = {
  managerAddress: Address;
  vestingId: `0x${string}`;
  recipient: Address;
  tokenSymbol?: string;
};

type RpcVestingJson = {
  managerAddress?: string;
  vestingId?: string;
  recipient?: string;
  tokenSymbol?: string;
};

function rowFromRpc(data: RpcVestingJson): StoredVestingRow | null {
  const manager = data.managerAddress;
  const vestingId = data.vestingId;
  const recipient = data.recipient;
  if (!manager || !vestingId || !recipient) return null;
  if (!vestingId.startsWith('0x')) return null;
  try {
    return {
      managerAddress: getAddress(manager),
      vestingId: vestingId as `0x${string}`,
      recipient: getAddress(recipient),
      tokenSymbol: data.tokenSymbol,
    };
  } catch {
    return null;
  }
}

export async function listVestingsForRecipientFromDb(
  recipientAddress: Address,
): Promise<StoredVestingRow[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('list_vestings_for_recipient', {
    p_recipient_address: recipientAddress,
  });

  if (error || !data || !Array.isArray(data)) return [];

  return (data as RpcVestingJson[])
    .map(rowFromRpc)
    .filter((row): row is StoredVestingRow => row != null);
}

export async function publishVestingSchedule(params: {
  managerAddress: Address;
  vestingId: `0x${string}`;
  recipient: Address;
  chainId?: number;
  tokenSymbol?: string;
  adminAddress?: Address;
}): Promise<void> {
  const supabase = getSupabaseClient();
  const publishKey = getSupabasePublishKey();
  if (!supabase || !publishKey) {
    throw new Error('Vesting registry publish is not configured.');
  }

  const { error } = await supabase.rpc('publish_vesting_schedule', {
    p_publish_key: publishKey,
    p_manager_address: params.managerAddress,
    p_vesting_id: params.vestingId,
    p_recipient_address: params.recipient,
    p_chain_id: params.chainId ?? SEPOLIA_CHAIN_ID,
    p_token_symbol: params.tokenSymbol ?? null,
    p_admin_address: params.adminAddress ?? null,
  });

  if (error) throw new Error(error.message);
}

export { isSupabaseConfigured, isSupabasePublishConfigured } from './config';
