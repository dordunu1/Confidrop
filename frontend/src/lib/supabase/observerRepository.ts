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
  claimType: 'airdrop' | 'disperse';
  tokenSymbol?: string;
  airdropAddress?: Address;
  recipientMasked: string;
  recipientCount?: number;
  txHash: Hex;
  claimedAt: string;
  amountLabel: string;
  totalAmount?: bigint;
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
  recipientCount?: number;
  txHash?: string;
  claimedAt?: string;
  amountLabel?: string;
  totalAmount?: string;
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
  if (!txHash?.startsWith('0x')) return null;
  if (data.claimType !== 'airdrop' && data.claimType !== 'disperse') return null;
  try {
    const item: ObserverClaimFeedRow = {
      id: data.id ?? txHash,
      chainId: data.chainId ?? SEPOLIA_CHAIN_ID,
      claimType: data.claimType as 'airdrop' | 'disperse',
      tokenSymbol: data.tokenSymbol,
      airdropAddress: data.airdropAddress ? getAddress(data.airdropAddress) : undefined,
      recipientMasked: data.recipientMasked ?? '••••••••',
      txHash: txHash as Hex,
      claimedAt: data.claimedAt ?? new Date().toISOString(),
      amountLabel: data.amountLabel ?? 'Encrypted',
    };
    if (data.recipientCount != null) item.recipientCount = data.recipientCount;
    if (data.totalAmount) {
      try {
        item.totalAmount = BigInt(data.totalAmount);
      } catch {
        // ignore invalid stored amount
      }
    }
    return item;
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

export async function listObserverDisperseFeed(params?: {
  limit?: number;
}): Promise<ObserverClaimFeedRow[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('list_observer_disperse_feed', {
    p_limit: params?.limit ?? 50,
  });

  if (error || !data || !Array.isArray(data)) return [];

  return (data as RpcObserverClaim[])
    .map(claimFromRpc)
    .filter((row): row is ObserverClaimFeedRow => row != null);
}

/** Airdrop claims plus public disperse history, newest first. */
export async function listObserverActivityFeed(params?: {
  airdropAddress?: Address;
  limit?: number;
}): Promise<ObserverClaimFeedRow[]> {
  const limit = params?.limit ?? 50;
  const fetchLimit = Math.min(Math.max(limit, 1), 200);

  const [claimRows, disperseRows] = await Promise.all([
    listObserverClaimFeed({
      airdropAddress: params?.airdropAddress,
      limit: fetchLimit,
    }),
    params?.airdropAddress ? Promise.resolve([]) : listObserverDisperseFeed({ limit: fetchLimit }),
  ]);

  return [...claimRows, ...disperseRows]
    .sort((a, b) => new Date(b.claimedAt).getTime() - new Date(a.claimedAt).getTime())
    .slice(0, fetchLimit);
}

export { isSupabaseConfigured } from './config';
