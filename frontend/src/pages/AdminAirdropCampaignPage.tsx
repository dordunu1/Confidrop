import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getAddress, isAddress } from 'viem';
import { useAccount } from 'wagmi';
import { ArrowLeft } from 'lucide-react';
import { AdminAirdropDistributionPanel } from '@/components/history/AdminAirdropDistributionPanel';
import { WalletGate } from '@/components/wizard/WalletGate';
import { SepoliaGate } from '@/components/wizard/SepoliaGate';
import { ZamaGate } from '@/components/wizard/ZamaGate';
import { ClaimLookupSkeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { isSupabaseConfigured } from '@/lib/supabase/activityRepository';
import {
  listAdminAirdropCampaigns,
  type AdminAirdropCampaign,
} from '@/lib/supabase/adminRepository';
import { shortenAddress } from '@/lib/utils';
import { useAppRole } from '@/providers/AppRoleProvider';

const PAGE_CLASS = 'mx-auto w-full max-w-6xl';

export function AdminAirdropCampaignPage() {
  const { campaignId } = useParams<{ campaignId: string }>();
  const navigate = useNavigate();
  const { address } = useAccount();
  const { role } = useAppRole();
  const [campaign, setCampaign] = useState<AdminAirdropCampaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (role === 'recipient') {
      navigate('/history', { replace: true });
    }
  }, [navigate, role]);

  const load = useCallback(async () => {
    if (role !== 'issuer') {
      setCampaign(null);
      setNotFound(true);
      setLoading(false);
      return;
    }

    if (!address || !isSupabaseConfigured() || !campaignId || !isAddress(campaignId)) {
      setCampaign(null);
      setNotFound(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setNotFound(false);
    try {
      const normalized = getAddress(campaignId).toLowerCase();
      const rows = await listAdminAirdropCampaigns(address);
      const match = rows.find((row) => row.airdropAddress.toLowerCase() === normalized);
      if (!match) {
        setCampaign(null);
        setNotFound(true);
      } else {
        setCampaign(match);
      }
    } finally {
      setLoading(false);
    }
  }, [address, campaignId, role]);

  useEffect(() => {
    void load();
  }, [load]);

  const title =
    campaign?.tokenSymbol != null
      ? `${campaign.tokenSymbol} airdrop`
      : campaign
        ? 'Airdrop campaign'
        : 'Campaign';

  return (
    <div className={PAGE_CLASS}>
      <section className="hero-gradient app-illustrated-hero app-illustrated-hero--history">
        <div className="app-illustrated-hero__copy">
          <Link
            to="/history"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)] underline-offset-2 hover:underline"
          >
            <ArrowLeft size={14} aria-hidden />
            Distributions created
          </Link>
          <h1 className="mt-3 text-3xl font-semibold">{title}</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Manage claim registry, review recipient allocations, and extend or withdraw the claim
            window. Amounts stay encrypted until recipients reveal them.
          </p>
          {campaign ? (
            <p className="mt-2 font-mono text-xs text-[var(--color-text-tertiary)]">
              {shortenAddress(campaign.airdropAddress, 10, 8)}
            </p>
          ) : null}
        </div>
        <img
          className="app-illustrated-hero__image"
          src="/illustrations/confidrop-history-encrypted-ledger.webp"
          alt=""
          aria-hidden="true"
        />
      </section>

      <WalletGate>
        <SepoliaGate>
          <ZamaGate>
            {!isSupabaseConfigured() ? (
              <p className="mt-8 text-sm text-[var(--color-text-secondary)]">
                Campaign management is not available on this deployment.
              </p>
            ) : loading ? (
              <div className="mt-8">
                <ClaimLookupSkeleton />
              </div>
            ) : notFound || !campaign || !address ? (
              <div className="mt-8 confidrop-panel px-6 py-16 text-center">
                <p className="text-sm font-semibold">Campaign not found</p>
                <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
                  This airdrop is not linked to your wallet, or the address is invalid.
                </p>
                <Button className="mt-6" variant="secondary" onClick={() => navigate('/history')}>
                  Back to history
                </Button>
              </div>
            ) : (
              <div className="mt-8 admin-distribution-page">
                <AdminAirdropDistributionPanel
                  campaign={campaign}
                  adminAddress={address}
                  layout="page"
                />
              </div>
            )}
          </ZamaGate>
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
