import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CLAIM_HUB_PAGE_CLASS } from '@/lib/pageLayout';
import { WalletGate } from '@/components/wizard/WalletGate';
import { SepoliaGate } from '@/components/wizard/SepoliaGate';
import { VestingClaimPanel } from '@/components/claim/VestingClaimPanel';
import { ClaimHubToolbar, type ClaimHubTab } from '@/components/claim/ClaimHubToolbar';
import { AirdropClaimPanel } from './ClaimPage';

export function ClaimHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = searchParams.get('tab');
  const initialTab: ClaimHubTab = tabFromUrl === 'vesting' ? 'vesting' : 'airdrop';
  const [tab, setTab] = useState<ClaimHubTab>(initialTab);
  const [campaignSearch, setCampaignSearch] = useState(searchParams.get('airdrop') ?? '');
  const [searchNonce, setSearchNonce] = useState(0);

  useEffect(() => {
    const t = searchParams.get('tab');
    setTab(t === 'vesting' ? 'vesting' : 'airdrop');
  }, [searchParams]);

  useEffect(() => {
    const fromUrl = searchParams.get('airdrop');
    if (fromUrl) setCampaignSearch(fromUrl);
  }, [searchParams]);

  useEffect(() => {
    if (searchParams.get('tab')) return;
    const params = new URLSearchParams(searchParams);
    params.set('tab', 'airdrop');
    setSearchParams(params, { replace: true });
  }, [searchParams, setSearchParams]);

  const selectTab = (next: ClaimHubTab) => {
    setTab(next);
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    if (next === 'vesting') {
      params.delete('airdrop');
      params.delete('manifest');
      params.delete('payload');
      setCampaignSearch('');
    }
    setSearchParams(params, { replace: true });
  };

  const submitSearch = () => {
    setSearchNonce((n) => n + 1);
  };

  return (
    <div className={CLAIM_HUB_PAGE_CLASS}>
      <section className="hero-gradient app-illustrated-hero app-illustrated-hero--claim">
        <div className="app-illustrated-hero__copy">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Recipients
          </p>
          <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Claim confidential tokens</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Connect the wallet that received an allocation. Pick a claim type, search by campaign ID,
            or choose from eligible campaigns below.
          </p>
        </div>
        <img
          className="app-illustrated-hero__image"
          src="/illustrations/confidrop-claim-wallet-sealed-token.webp"
          alt=""
          aria-hidden="true"
        />
      </section>

      <ClaimHubToolbar
        tab={tab}
        onTabChange={selectTab}
        searchValue={campaignSearch}
        onSearchChange={setCampaignSearch}
        onSearchSubmit={submitSearch}
        searchPlaceholder={
          tab === 'vesting'
            ? 'Filter by manager, vesting ID, or token…'
            : 'Search campaign ID (0x…)'
        }
      />

      <WalletGate>
        <SepoliaGate>
          <div className="mt-6 w-full">
            {tab === 'airdrop' ? (
              <AirdropClaimPanel campaignSearch={campaignSearch} searchNonce={searchNonce} />
            ) : (
              <VestingClaimPanel campaignSearch={campaignSearch} />
            )}
          </div>
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
