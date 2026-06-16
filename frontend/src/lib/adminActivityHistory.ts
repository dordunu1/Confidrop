import type { AdminAirdropCampaign, AdminVestingSchedule } from '@/lib/supabase/adminRepository';
import type { AdminDisperseRow } from '@/lib/supabase/disperseRepository';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { shortenAddress } from '@/lib/utils';

export type AdminActivityKind = 'airdrop' | 'vesting' | 'disperse';

export type AdminActivityRow = {
  id: string;
  kind: AdminActivityKind;
  createdAt: string;
  tokenSymbol?: string;
  title: string;
  recipientsLabel: string;
  recipientCount?: number;
  totalSentLabel: string;
  totalSentIsPrivate: boolean;
  totalSentAmount?: bigint;
  status: string;
  statusTone: 'neutral' | 'active' | 'settled' | 'complete';
  airdropAddress?: AdminAirdropCampaign['airdropAddress'];
  managerAddress?: AdminVestingSchedule['managerAddress'];
  vestingId?: AdminVestingSchedule['vestingId'];
  txHash?: AdminDisperseRow['txHash'];
};

export type AdminHistoryStats = {
  activeCampaigns: number;
  totalPrivateValueLabel: string;
  privateValueBySymbol: Record<string, bigint>;
  recipientsServed: number;
};

export function getVestingStatus(schedule: AdminVestingSchedule): string {
  const now = Math.floor(Date.now() / 1000);
  const start = schedule.startTimestamp ?? 0;
  const end = schedule.endTimestamp ?? 0;
  const cliff = start + (schedule.cliffSeconds ?? 0);

  if (!start || !end) return 'Active';
  if (now < start) return 'Scheduled';
  if (now < cliff) return 'Cliff';
  if (now < end) return 'Unlocking';
  return 'Complete';
}

function getAirdropStatus(campaign: AdminAirdropCampaign): string {
  if (campaign.claimCount > 0) return 'Funded';
  return 'Live';
}

export function formatRecipientCount(count: number): string {
  return count === 1 ? '1 recipient' : `${count.toLocaleString()} recipients`;
}

const MASKED_AMOUNT = '••••';

function maskedAmount(): string {
  return MASKED_AMOUNT;
}

export function buildAdminActivityRows(
  campaigns: AdminAirdropCampaign[],
  vestings: AdminVestingSchedule[],
  disperses: AdminDisperseRow[],
): AdminActivityRow[] {
  const rows: AdminActivityRow[] = [];

  for (const campaign of campaigns) {
    rows.push({
      id: `airdrop-${campaign.airdropAddress}`,
      kind: 'airdrop',
      createdAt: campaign.createdAt,
      tokenSymbol: campaign.tokenSymbol,
      title: 'Airdrop campaign',
      recipientsLabel: formatRecipientCount(campaign.claimCount),
      recipientCount: campaign.claimCount,
      totalSentLabel: maskedAmount(),
      totalSentIsPrivate: true,
      totalSentAmount: campaign.fundAmount,
      status: getAirdropStatus(campaign),
      statusTone: campaign.claimCount > 0 ? 'active' : 'neutral',
      airdropAddress: campaign.airdropAddress,
    });
  }

  for (const schedule of vestings) {
    const status = getVestingStatus(schedule);
    rows.push({
      id: `vesting-${schedule.managerAddress}-${schedule.vestingId}`,
      kind: 'vesting',
      createdAt: schedule.createdAt,
      tokenSymbol: schedule.tokenSymbol,
      title: schedule.memberName?.trim() || schedule.memberRole?.trim() || 'Vesting schedule',
      recipientsLabel: '1 recipient',
      recipientCount: 1,
      totalSentLabel: maskedAmount(),
      totalSentIsPrivate: true,
      totalSentAmount: schedule.totalAmount,
      status,
      statusTone: status === 'Complete' ? 'complete' : 'active',
      managerAddress: schedule.managerAddress,
      vestingId: schedule.vestingId,
    });
  }

  for (const disperse of disperses) {
    rows.push({
      id: `disperse-${disperse.txHash}`,
      kind: 'disperse',
      createdAt: disperse.createdAt,
      tokenSymbol: disperse.tokenSymbol,
      title: 'Confidential disperse',
      recipientsLabel:
        disperse.recipientCount === 1
          ? '1 wallet'
          : `${disperse.recipientCount.toLocaleString()} wallets`,
      totalSentLabel: `${formatBalanceDisplay(disperse.totalAmount, CONFIDENTIAL_DECIMALS)}${
        disperse.tokenSymbol ? ` ${disperse.tokenSymbol}` : ''
      }`,
      totalSentIsPrivate: false,
      status: 'Settled',
      statusTone: 'settled',
      txHash: disperse.txHash,
    });
  }

  return rows.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

function addAmountBySymbol(
  totals: Record<string, bigint>,
  amount: bigint | undefined,
  symbol: string | undefined,
) {
  if (amount == null || amount <= 0n || !symbol?.trim()) return;
  const key = symbol.trim();
  totals[key] = (totals[key] ?? 0n) + amount;
}

export function computePrivateValueBySymbol(
  campaigns: AdminAirdropCampaign[],
  vestings: AdminVestingSchedule[],
  disperses: AdminDisperseRow[],
): Record<string, bigint> {
  const totals: Record<string, bigint> = {};

  for (const campaign of campaigns) {
    addAmountBySymbol(totals, campaign.fundAmount, campaign.tokenSymbol);
  }
  for (const schedule of vestings) {
    addAmountBySymbol(totals, schedule.totalAmount, schedule.tokenSymbol);
  }
  for (const disperse of disperses) {
    addAmountBySymbol(totals, disperse.totalAmount, disperse.tokenSymbol);
  }

  return totals;
}

export function formatPrivateValueReveal(totals: Record<string, bigint>): string {
  const entries = Object.entries(totals).filter(([, amount]) => amount > 0n);
  if (entries.length === 0) return '';

  return entries
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([symbol, amount]) =>
      `${formatBalanceDisplay(amount, CONFIDENTIAL_DECIMALS)} ${symbol}`.trim(),
    )
    .join(' · ');
}

export function computeAdminHistoryStats(
  campaigns: AdminAirdropCampaign[],
  vestings: AdminVestingSchedule[],
  disperses: AdminDisperseRow[],
): AdminHistoryStats {
  const activeCampaigns =
    campaigns.length +
    vestings.filter((row) => getVestingStatus(row) !== 'Complete').length +
    disperses.length;

  const recipientsServed =
    campaigns.reduce((sum, row) => sum + row.claimCount, 0) +
    vestings.length +
    disperses.reduce((sum, row) => sum + row.recipientCount, 0);

  const privateValueBySymbol = computePrivateValueBySymbol(campaigns, vestings, disperses);

  return {
    activeCampaigns,
    totalPrivateValueLabel: MASKED_AMOUNT,
    privateValueBySymbol,
    recipientsServed,
  };
}

export function adminActivityReference(row: AdminActivityRow): string {
  if (row.kind === 'airdrop' && row.airdropAddress) {
    return shortenAddress(row.airdropAddress, 8, 6);
  }
  if (row.kind === 'vesting' && row.vestingId) {
    return shortenAddress(row.vestingId, 8, 6);
  }
  if (row.kind === 'disperse' && row.txHash) {
    return shortenAddress(row.txHash, 8, 6);
  }
  return '—';
}
