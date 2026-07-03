import { getAddress, type Address, type Hex } from 'viem';
import { SEPOLIA_CHAIN_ID } from '@/lib/chains';
import { getSupabaseClient } from './client';

export type ObserverAirdropCampaign = {
  airdropAddress: Address;
  tokenSymbol?: string;
  chainId: number;
  createdAt: string;
  recipientCount: number;
  claimedCount: number;
  claimWindowEndAt?: string;
  hasWithdrawn: boolean;
  withdrawnAt?: string;
};

export type ObserverClaimFeedRow = {
  id: string;
  chainId: number;
  claimType: 'airdrop';
  tokenSymbol?: string;
  airdropAddress?: Address;
  recipientMasked: string;
  txHash: Hex;
  claimedAt: string;
  amountLabel: string;
};

type RpcObserverCampaign = {
  airdropAddress?: string;
  tokenSymbol?: string;
  chainId?: number;
  createdAt?: string;
  recipientCount?: number;
  claimedCount?: number;
  claimWindowEndAt?: string;
  hasWithdrawn?: boolean;
  withdrawnAt?: string;
};

type RpcObserverClaim = {
  id?: string;
  chainId?: number;
  claimType?: string;
  tokenSymbol?: string;
  airdropAddress?: string;
  recipientMasked?: string;
  txHash?: string;
  claimedAt?: string;
  amountLabel?: string;
};

function campaignFromRpc(data: RpcObserverCampaign): ObserverAirdropCampaign | null {
  if (!data.airdropAddress?.startsWith('0x')) return null;
  try {
    const item: ObserverAirdropCampaign = {
      airdropAddress: getAddress(data.airdropAddress),
      chainId: data.chainId ?? SEPOLIA_CHAIN_ID,
      createdAt: data.createdAt ?? new Date().toISOString(),
      recipientCount: data.recipientCount ?? 0,
      claimedCount: data.claimedCount ?? 0,
      hasWithdrawn: Boolean(data.hasWithdrawn),
    };
    if (data.tokenSymbol) item.tokenSymbol = data.tokenSymbol;
    if (data.claimWindowEndAt) item.claimWindowEndAt = data.claimWindowEndAt;
    if (data.withdrawnAt) item.withdrawnAt = data.withdrawnAt;
    return item;
  } catch {
    return null;
  }
}

function claimFromRpc(data: RpcObserverClaim): ObserverClaimFeedRow | null {
  const txHash = data.txHash;
  if (!txHash?.startsWith('0x') || data.claimType !== 'airdrop') return null;
  try {
    return {
      id: data.id ?? txHash,
      chainId: data.chainId ?? SEPOLIA_CHAIN_ID,
      claimType: 'airdrop',
      tokenSymbol: data.tokenSymbol,
      airdropAddress: data.airdropAddress ? getAddress(data.airdropAddress) : undefined,
      recipientMasked: data.recipientMasked ?? '••••••••',
      txHash: txHash as Hex,
      claimedAt: data.claimedAt ?? new Date().toISOString(),
      amountLabel: data.amountLabel ?? 'Encrypted',
    };
  } catch {
    return null;
  }
}

export async function listObserverAirdropCampaigns(): Promise<ObserverAirdropCampaign[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('list_observer_airdrop_campaigns');
  if (error || !data || !Array.isArray(data)) return [];

  return (data as RpcObserverCampaign[])
    .map(campaignFromRpc)
    .filter((row): row is ObserverAirdropCampaign => row != null);
}

export async function listObserverClaimFeed(params?: {
  airdropAddress?: Address;
  limit?: number;
}): Promise<ObserverClaimFeedRow[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('list_observer_claim_feed', {
    p_airdrop_address: params?.airdropAddress ?? null,
    p_limit: params?.limit ?? 50,
  });

  if (error || !data || !Array.isArray(data)) return [];

  return (data as RpcObserverClaim[])
    .map(claimFromRpc)
    .filter((row): row is ObserverClaimFeedRow => row != null);
}

export { isSupabaseConfigured } from './config';
