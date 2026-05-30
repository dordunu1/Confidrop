import { getAddress, type Address, type Hex } from 'viem';
import { SEPOLIA_CHAIN_ID } from '@/lib/chains';
import { getSupabaseClient } from './client';

export type AdminDisperseRow = {
  txHash: Hex;
  tokenSymbol?: string;
  chainId: number;
  recipientCount: number;
  totalAmount: bigint;
  singletonAddress?: Address;
  createdAt: string;
};

type RpcAdminDisperse = {
  txHash?: string;
  tokenSymbol?: string;
  chainId?: number;
  recipientCount?: number;
  totalAmount?: string;
  singletonAddress?: string;
  createdAt?: string;
};

export async function recordDisperseActivity(params: {
  adminAddress: Address;
  txHash: Hex;
  recipientCount: number;
  totalAmount: bigint;
  chainId?: number;
  tokenSymbol?: string;
  singletonAddress?: Address;
}): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { error } = await supabase.rpc('record_disperse_activity', {
    p_admin_address: params.adminAddress,
    p_tx_hash: params.txHash,
    p_recipient_count: params.recipientCount,
    p_total_amount: params.totalAmount.toString(),
    p_chain_id: params.chainId ?? SEPOLIA_CHAIN_ID,
    p_token_symbol: params.tokenSymbol ?? null,
    p_singleton_address: params.singletonAddress ?? null,
  });

  if (error) throw new Error(error.message);
}

export async function listAdminDisperses(adminAddress: Address): Promise<AdminDisperseRow[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('list_admin_disperses', {
    p_admin_address: adminAddress,
  });

  if (error || !data || !Array.isArray(data)) return [];

  const rows: AdminDisperseRow[] = [];
  for (const row of data as RpcAdminDisperse[]) {
    if (!row.txHash?.startsWith('0x') || row.recipientCount == null || !row.totalAmount) continue;
    try {
      const item: AdminDisperseRow = {
        txHash: row.txHash as Hex,
        chainId: row.chainId ?? SEPOLIA_CHAIN_ID,
        recipientCount: row.recipientCount,
        totalAmount: BigInt(row.totalAmount),
        createdAt: row.createdAt ?? new Date().toISOString(),
      };
      if (row.tokenSymbol) item.tokenSymbol = row.tokenSymbol;
      if (row.singletonAddress) item.singletonAddress = getAddress(row.singletonAddress);
      rows.push(item);
    } catch {
      // skip invalid row
    }
  }
  return rows;
}

export { isSupabaseConfigured } from './config';
