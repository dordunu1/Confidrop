import { getAddress, type Address, type Hex } from 'viem';
import { SEPOLIA_CHAIN_ID } from '@/lib/chains';
import { getSupabaseClient } from './client';

export type ClaimActivityType = 'airdrop' | 'vesting';

export type ClaimActivityRow = {
  id: string;
  chainId: number;
  claimType: ClaimActivityType;
  tokenSymbol?: string;
  airdropAddress?: Address;
  managerAddress?: Address;
  vestingId?: Hex;
  txHash: Hex;
  claimedAt: string;
  encryptedHandle?: Hex;
};

type RpcActivityJson = {
  id?: string;
  chainId?: number;
  claimType?: string;
  tokenSymbol?: string;
  airdropAddress?: string;
  managerAddress?: string;
  vestingId?: string;
  txHash?: string;
  claimedAt?: string;
  encryptedHandle?: string;
};

function rowFromRpc(data: RpcActivityJson): ClaimActivityRow | null {
  const txHash = data.txHash;
  const claimType = data.claimType;
  if (!txHash?.startsWith('0x') || (claimType !== 'airdrop' && claimType !== 'vesting')) {
    return null;
  }
  try {
    return {
      id: data.id ?? txHash,
      chainId: data.chainId ?? SEPOLIA_CHAIN_ID,
      claimType,
      tokenSymbol: data.tokenSymbol,
      airdropAddress: data.airdropAddress ? getAddress(data.airdropAddress) : undefined,
      managerAddress: data.managerAddress ? getAddress(data.managerAddress) : undefined,
      vestingId: data.vestingId as Hex | undefined,
      txHash: txHash as Hex,
      claimedAt: data.claimedAt ?? new Date().toISOString(),
      encryptedHandle: data.encryptedHandle?.startsWith('0x')
        ? (data.encryptedHandle as Hex)
        : undefined,
    };
  } catch {
    return null;
  }
}

export async function recordClaimActivity(params: {
  recipient: Address;
  claimType: ClaimActivityType;
  txHash: Hex;
  chainId?: number;
  tokenSymbol?: string;
  airdropAddress?: Address;
  managerAddress?: Address;
  vestingId?: Hex;
  encryptedHandle?: Hex;
}): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { error } = await supabase.rpc('record_claim_activity', {
    p_recipient_address: params.recipient,
    p_claim_type: params.claimType,
    p_tx_hash: params.txHash,
    p_chain_id: params.chainId ?? SEPOLIA_CHAIN_ID,
    p_token_symbol: params.tokenSymbol ?? null,
    p_airdrop_address: params.airdropAddress ?? null,
    p_manager_address: params.managerAddress ?? null,
    p_vesting_id: params.vestingId ?? null,
    p_encrypted_handle: params.encryptedHandle ?? null,
  });

  if (error) throw new Error(error.message);
}

export async function listClaimActivityForRecipient(
  recipient: Address,
): Promise<ClaimActivityRow[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('list_claim_activity_for_recipient', {
    p_recipient_address: recipient,
  });

  if (error || !data || !Array.isArray(data)) return [];

  return (data as RpcActivityJson[])
    .map(rowFromRpc)
    .filter((row): row is ClaimActivityRow => row != null);
}

export { isSupabaseConfigured } from './config';
