import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAccount } from 'wagmi';
import {
  listAdminAirdropCampaigns,
  type AdminAirdropCampaign,
} from '@/lib/supabase/adminRepository';
import { isSupabaseConfigured } from '@/lib/supabase/activityRepository';
import { WalletGate } from '@/components/wizard/WalletGate';
import { SepoliaGate } from '@/components/wizard/SepoliaGate';
import { ZamaGate } from '@/components/wizard/ZamaGate';
import { ClaimLookupSkeleton } from '@/components/ui/Skeleton';
import { AirdropCampaignPicker } from '@/components/withdraw/AirdropCampaignPicker';
import { AirdropWithdrawPanel } from '@/components/withdraw/AirdropWithdrawWorkspace';

const WITHDRAW_PAGE_CLASS = 'mx-auto w-full max-w-6xl';

function sortCampaigns(rows: AdminAirdropCampaign[]): AdminAirdropCampaign[] {
  return [...rows].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export function WithdrawPage() {
  const { address } = useAccount();
  const [campaigns, setCampaigns] = useState<AdminAirdropCampaign[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<AdminAirdropCampaign | null>(null);

  const loadCampaigns = useCallback(async () => {
    if (!address || !isSupabaseConfigured()) {
      setCampaigns([]);
      setSelected(null);
      return;
    }

    setLoading(true);
    try {
      const rows = sortCampaigns(await listAdminAirdropCampaigns(address));
      setCampaigns(rows);
      setSelected((current) => {
        if (current && rows.some((row) => row.airdropAddress === current.airdropAddress)) {
          return current;
        }
        return rows[0] ?? null;
      });
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  const campaignCountLabel = useMemo(() => {
    if (campaigns.length === 0) return null;
    return `${campaigns.length.toLocaleString()} campaign${campaigns.length === 1 ? '' : 's'}`;
  }, [campaigns.length]);

  return (
    <div className={WITHDRAW_PAGE_CLASS}>
      <section className="hero-gradient app-illustrated-hero app-illustrated-hero--withdraw">
        <div className="app-illustrated-hero__copy">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Admin
          </p>
          <h1 className="mt-2 text-3xl font-semibold">Withdraw</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Extend an open claim window or withdraw remaining confidential tokens after it closes.
            Both actions are signed by the contracting server with the claim admin key.
          </p>
        </div>
        <img
          className="app-illustrated-hero__image"
          src="/illustrations/confidrop-shield-unshield-token.webp"
          alt=""
          aria-hidden="true"
        />
      </section>

      <WalletGate>
        <SepoliaGate>
          <ZamaGate>
            {!isSupabaseConfigured() ? (
              <p className="mt-8 text-sm text-[var(--color-text-secondary)]">
                Withdrawals are not available on this deployment.
              </p>
            ) : loading ? (
              <div className="mt-8">
                <ClaimLookupSkeleton />
              </div>
            ) : campaigns.length === 0 ? (
              <div className="confidrop-panel mt-8 px-6 py-16 text-center sm:py-20">
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                  No airdrop campaigns yet
                </p>
                <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
                  Campaigns you create and publish from the Airdrop wizard will appear here for
                  withdrawal after their claim windows close.
                </p>
              </div>
            ) : (
              <section className="confidrop-section mt-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="admin-history-section__eyebrow">Unclaimed funds</p>
                    <h2 className="text-lg font-semibold">Withdraw from campaign</h2>
                    <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                      Choose one of your published airdrops{campaignCountLabel ? ` · ${campaignCountLabel}` : ''}.
                      Status and claim progress load for the selected campaign only.
                    </p>
                  </div>
                  <AirdropCampaignPicker
                    className="w-full sm:w-auto sm:min-w-[260px]"
                    campaigns={campaigns}
                    value={selected}
                    onChange={setSelected}
                    placeholder="Select campaign"
                  />
                </div>

                {selected && address ? (
                  <div className="mt-7 flex flex-col items-start gap-7">
                    <AirdropWithdrawPanel campaign={selected} operatorAddress={address} />
                  </div>
                ) : null}
              </section>
            )}
          </ZamaGate>
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
