import type { ObserverAirdropCampaign } from '@/lib/supabase/observerRepository';

export type ObserverCampaignStatusTone = 'active' | 'ended' | 'neutral';

export type ObserverCampaignStatus = {
  label: string;
  detail?: string;
  tone: ObserverCampaignStatusTone;
};

function daysUntil(iso: string): number {
  const end = new Date(iso).getTime();
  const diff = end - Date.now();
  if (diff <= 0) return 0;
  return Math.ceil(diff / 86_400_000);
}

export function resolveObserverCampaignStatus(
  campaign: ObserverAirdropCampaign,
): ObserverCampaignStatus {
  if (campaign.hasWithdrawn) {
    return {
      label: 'Ended',
      detail: campaign.withdrawnAt ? 'Campaign withdrawn' : 'Withdrawn',
      tone: 'ended',
    };
  }

  if (campaign.claimWindowEndAt) {
    const daysLeft = daysUntil(campaign.claimWindowEndAt);
    if (daysLeft <= 0) {
      return {
        label: 'Ended',
        detail: 'Claim window closed',
        tone: 'ended',
      };
    }
    return {
      label: 'Active',
      detail: daysLeft === 1 ? '1 day left' : `${daysLeft} days left`,
      tone: 'active',
    };
  }

  if (campaign.recipientCount > 0 && campaign.claimedCount >= campaign.recipientCount) {
    return {
      label: 'Ended',
      detail: 'All allocations claimed',
      tone: 'ended',
    };
  }

  return {
    label: 'Active',
    detail: 'Claim window open',
    tone: 'active',
  };
}

export function countActiveObserverCampaigns(campaigns: ObserverAirdropCampaign[]): number {
  return campaigns.filter((c) => resolveObserverCampaignStatus(c).tone === 'active').length;
}
