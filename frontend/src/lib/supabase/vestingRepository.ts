import { getAddress, type Address } from 'viem';
import { SEPOLIA_CHAIN_ID } from '@/lib/chains';
import { getSupabaseClient } from './client';
import { getSupabasePublishKey } from './config';

export type StoredVestingRow = {
  managerAddress: Address;
  vestingId: `0x${string}`;
  recipient: Address;
  tokenSymbol?: string;
  memberName?: string;
  memberRole?: string;
};

type RpcVestingJson = {
  managerAddress?: string;
  vestingId?: string;
  recipient?: string;
  tokenSymbol?: string;
  memberName?: string;
  memberRole?: string;
};

function rowFromRpc(data: RpcVestingJson): StoredVestingRow | null {
  const manager = data.managerAddress;
  const vestingId = data.vestingId;
  const recipient = data.recipient;
  if (!manager || !vestingId || !recipient) return null;
  if (!vestingId.startsWith('0x')) return null;
  try {
    const row: StoredVestingRow = {
      managerAddress: getAddress(manager),
      vestingId: vestingId as `0x${string}`,
      recipient: getAddress(recipient),
    };
    if (data.tokenSymbol) row.tokenSymbol = data.tokenSymbol;
    if (data.memberName?.trim()) row.memberName = data.memberName.trim();
    if (data.memberRole?.trim()) row.memberRole = data.memberRole.trim();
    return row;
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

/** Dedicated RPC name — avoids PostgreSQL overload conflicts on shared Supabase projects. */
const PUBLISH_VESTING_RPC = 'confidrop_publish_vesting_schedule';

export async function publishVestingSchedule(params: {
  managerAddress: Address;
  vestingId: `0x${string}`;
  recipient: Address;
  chainId?: number;
  tokenSymbol?: string;
  adminAddress?: Address;
  batchId?: string;
  memberName?: string;
  memberRole?: string;
  startTimestamp?: number;
  endTimestamp?: number;
  cliffSeconds?: number;
  releaseIntervalSecs?: number;
  totalAmount?: bigint;
}): Promise<void> {
  const supabase = getSupabaseClient();
  const publishKey = getSupabasePublishKey();
  if (!supabase || !publishKey) {
    throw new Error('Vesting registry publish is not configured.');
  }

  const { error } = await supabase.rpc(PUBLISH_VESTING_RPC, {
    p_publish_key: publishKey,
    p_manager_address: params.managerAddress,
    p_vesting_id: params.vestingId,
    p_recipient_address: params.recipient,
    p_chain_id: params.chainId ?? SEPOLIA_CHAIN_ID,
    p_token_symbol: params.tokenSymbol ?? null,
    p_admin_address: params.adminAddress ?? null,
    p_batch_id: params.batchId ?? null,
    p_member_name: params.memberName ?? null,
    p_member_role: params.memberRole ?? null,
    p_start_timestamp: params.startTimestamp ?? null,
    p_end_timestamp: params.endTimestamp ?? null,
    p_cliff_seconds: params.cliffSeconds ?? null,
    p_release_interval_secs: params.releaseIntervalSecs ?? null,
    p_total_amount: params.totalAmount?.toString() ?? null,
  });

  if (error) {
    if (
      error.code === 'PGRST202' ||
      (error.message ?? '').toLowerCase().includes('confidrop_publish_vesting_schedule')
    ) {
      throw new Error(
        'Supabase migration missing: run supabase/migrations/20250531140000_confidrop_publish_vesting_rpc.sql in the SQL editor.',
      );
    }
    throw new Error(error.message);
  }
}

export { isSupabaseConfigured, isSupabasePublishConfigured } from './config';
