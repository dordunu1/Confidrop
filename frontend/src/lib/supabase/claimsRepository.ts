import { getAddress, type Address } from 'viem';
import type { ClaimPayload, IssuedClaim } from '@/lib/claimPayload';
import { SEPOLIA_CHAIN_ID } from '@/lib/chains';
import { getSupabaseClient } from './client';
import { getSupabasePublishKey } from './config';

export type StoredClaimRow = {
  airdropAddress: Address;
  recipient: Address;
  tokenSymbol?: string;
  payload: ClaimPayload;
};

type RpcClaimJson = {
  airdropAddress?: string;
  recipient?: string;
  tokenSymbol?: string;
  encryptedInput?: {
    handle?: string;
    inputProof?: string;
  };
  signature?: string;
};

function rowFromRpc(data: RpcClaimJson): StoredClaimRow | null {
  const handle = data.encryptedInput?.handle;
  const inputProof = data.encryptedInput?.inputProof;
  const signature = data.signature;
  const recipient = data.recipient;
  const airdrop = data.airdropAddress;

  if (
    !handle ||
    !inputProof ||
    !signature ||
    !recipient ||
    !airdrop ||
    !handle.startsWith('0x') ||
    !signature.startsWith('0x')
  ) {
    return null;
  }

  return {
    airdropAddress: getAddress(airdrop),
    recipient: getAddress(recipient),
    tokenSymbol: data.tokenSymbol,
    payload: {
      encryptedInput: {
        handle: handle as `0x${string}`,
        inputProof: inputProof as `0x${string}`,
      },
      signature: signature as `0x${string}`,
    },
  };
}

/** Claim row for UI — no cleartext amount. */
export function toIssuedClaim(row: StoredClaimRow): IssuedClaim {
  return {
    recipient: row.recipient,
    amount: '—',
    encryptedInput: row.payload.encryptedInput,
    signature: row.payload.signature,
  };
}

export async function fetchClaimForRecipient(
  airdropAddress: Address,
  recipientAddress: Address,
): Promise<StoredClaimRow | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase.rpc('get_claim_for_recipient', {
    p_airdrop_address: airdropAddress,
    p_recipient_address: recipientAddress,
  });

  if (error || !data) return null;
  return rowFromRpc(data as RpcClaimJson);
}

/** Token symbol from campaigns registry for a campaign / airdrop clone address. */
export async function fetchCampaignTokenSymbol(
  airdropAddress: Address,
): Promise<string | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase.rpc('get_campaign_token_symbol', {
    p_airdrop_address: airdropAddress,
  });

  if (error || data == null) return null;
  const symbol = typeof data === 'string' ? data : String(data);
  return symbol.trim() ? symbol.trim() : null;
}

/**
 * Resolve campaign token from Supabase — tries campaigns RPC, then claim rows
 * (list_claims_for_recipient joins campaigns.token_symbol).
 */
export async function resolveCampaignTokenSymbol(
  airdropAddress: Address,
  recipientAddress?: Address,
): Promise<string | null> {
  const normalized = airdropAddress.toLowerCase();

  const fromCampaign = await fetchCampaignTokenSymbol(airdropAddress);
  if (fromCampaign) return fromCampaign;

  if (recipientAddress) {
    const rows = await listClaimsForRecipientFromDb(recipientAddress);
    const fromList = rows.find((r) => r.airdropAddress.toLowerCase() === normalized)?.tokenSymbol;
    if (fromList) return fromList;

    const row = await fetchClaimForRecipient(airdropAddress, recipientAddress);
    if (row?.tokenSymbol) return row.tokenSymbol;
  }

  return null;
}

export async function listClaimsForRecipientFromDb(
  recipientAddress: Address,
): Promise<StoredClaimRow[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('list_claims_for_recipient', {
    p_recipient_address: recipientAddress,
  });

  if (error || !data || !Array.isArray(data)) return [];

  return (data as RpcClaimJson[])
    .map(rowFromRpc)
    .filter((row): row is StoredClaimRow => row != null);
}

export type PublishClaimInput = {
  recipient: Address;
  encryptedInput: ClaimPayload['encryptedInput'];
  signature: ClaimPayload['signature'];
};

export async function recordCampaignFund(params: {
  airdropAddress: Address;
  fundAmount: bigint;
  chainId?: number;
  tokenSymbol?: string;
  adminAddress?: Address;
}): Promise<void> {
  const supabase = getSupabaseClient();
  const publishKey = getSupabasePublishKey();
  if (!supabase || !publishKey) {
    throw new Error('Claim registry publish is not configured.');
  }

  const { error } = await supabase.rpc('confidrop_record_campaign_fund', {
    p_publish_key: publishKey,
    p_airdrop_address: params.airdropAddress,
    p_chain_id: params.chainId ?? SEPOLIA_CHAIN_ID,
    p_token_symbol: params.tokenSymbol ?? null,
    p_admin_address: params.adminAddress ?? null,
    p_fund_amount: params.fundAmount.toString(),
  });

  if (error) throw new Error(error.message);
}

export async function publishCampaignClaims(params: {
  airdropAddress: Address;
  chainId?: number;
  tokenSymbol?: string;
  adminAddress?: Address;
  fundAmount?: bigint;
  claims: PublishClaimInput[];
}): Promise<number> {
  const supabase = getSupabaseClient();
  const publishKey = getSupabasePublishKey();
  if (!supabase || !publishKey) {
    throw new Error('Claim registry publish is not configured.');
  }

  const payload = params.claims.map((c) => ({
    recipient: c.recipient,
    encryptedInput: c.encryptedInput,
    signature: c.signature,
  }));

  const { data, error } = await supabase.rpc('publish_campaign_claims', {
    p_publish_key: publishKey,
    p_airdrop_address: params.airdropAddress,
    p_chain_id: params.chainId ?? SEPOLIA_CHAIN_ID,
    p_token_symbol: params.tokenSymbol ?? null,
    p_claims: payload,
    p_admin_address: params.adminAddress ?? null,
    p_fund_amount: params.fundAmount?.toString() ?? null,
  });

  if (error) {
    throw new Error(error.message);
  }

  return typeof data === 'number' ? data : Number(data);
}

/**
 * Post encrypted claim authorizations to the Supabase registry ("Post Claims" in UI).
 * The TokenOps SDK exposes `encryptUint64` + `signClaimAuthorization` for issuing;
 * registry posting is app-level via the `publish_campaign_claims` RPC.
 */
export const postCampaignClaims = publishCampaignClaims;

export { isSupabaseConfigured, isSupabasePublishConfigured } from './config';
