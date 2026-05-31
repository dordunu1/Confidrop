import { getAddress, type Address } from 'viem';
import { getSupabaseClient } from './client';

export type AdminAirdropCampaign = {
  airdropAddress: Address;
  tokenSymbol?: string;
  chainId: number;
  createdAt: string;
  claimCount: number;
};

export type AdminVestingSchedule = {
  managerAddress: Address;
  vestingId: `0x${string}`;
  recipient: Address;
  tokenSymbol?: string;
  chainId: number;
  createdAt: string;
  batchId?: string;
  memberName?: string;
  memberRole?: string;
  startTimestamp?: number;
  endTimestamp?: number;
  cliffSeconds?: number;
  releaseIntervalSecs?: number;
};

type RpcAdminCampaign = {
  airdropAddress?: string;
  tokenSymbol?: string;
  chainId?: number;
  createdAt?: string;
  claimCount?: number;
};

type RpcAdminVesting = {
  managerAddress?: string;
  vestingId?: string;
  recipient?: string;
  tokenSymbol?: string;
  chainId?: number;
  createdAt?: string;
  batchId?: string;
  memberName?: string;
  memberRole?: string;
  startTimestamp?: number;
  endTimestamp?: number;
  cliffSeconds?: number;
  releaseIntervalSecs?: number;
};

export async function listAdminAirdropCampaigns(
  adminAddress: Address,
): Promise<AdminAirdropCampaign[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('list_admin_airdrop_campaigns', {
    p_admin_address: adminAddress,
  });

  if (error || !data || !Array.isArray(data)) return [];

  const rows: AdminAirdropCampaign[] = [];
  for (const row of data as RpcAdminCampaign[]) {
    if (!row.airdropAddress) continue;
    try {
      const item: AdminAirdropCampaign = {
        airdropAddress: getAddress(row.airdropAddress),
        chainId: row.chainId ?? 11155111,
        createdAt: row.createdAt ?? new Date().toISOString(),
        claimCount: row.claimCount ?? 0,
      };
      if (row.tokenSymbol) item.tokenSymbol = row.tokenSymbol;
      rows.push(item);
    } catch {
      // skip invalid row
    }
  }
  return rows;
}

export async function listAdminVestingSchedules(
  adminAddress: Address,
): Promise<AdminVestingSchedule[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('list_admin_vesting_schedules', {
    p_admin_address: adminAddress,
  });

  if (error || !data || !Array.isArray(data)) return [];

  const rows: AdminVestingSchedule[] = [];
  for (const row of data as RpcAdminVesting[]) {
    if (!row.managerAddress || !row.vestingId || !row.recipient) continue;
    if (!row.vestingId.startsWith('0x')) continue;
    try {
      const item: AdminVestingSchedule = {
        managerAddress: getAddress(row.managerAddress),
        vestingId: row.vestingId as `0x${string}`,
        recipient: getAddress(row.recipient),
        chainId: row.chainId ?? 11155111,
        createdAt: row.createdAt ?? new Date().toISOString(),
      };
      if (row.tokenSymbol) item.tokenSymbol = row.tokenSymbol;
      if (row.batchId) item.batchId = row.batchId;
      if (row.memberName) item.memberName = row.memberName;
      if (row.memberRole) item.memberRole = row.memberRole;
      if (row.startTimestamp != null) item.startTimestamp = row.startTimestamp;
      if (row.endTimestamp != null) item.endTimestamp = row.endTimestamp;
      if (row.cliffSeconds != null) item.cliffSeconds = row.cliffSeconds;
      if (row.releaseIntervalSecs != null) item.releaseIntervalSecs = row.releaseIntervalSecs;
      rows.push(item);
    } catch {
      // skip invalid row
    }
  }
  return rows;
}
