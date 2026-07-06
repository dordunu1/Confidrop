import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowLeft01Icon, ViewIcon } from '@hugeicons/core-free-icons';
import { ExternalLink } from 'lucide-react';
import { formatActivityDate, sepoliaTxUrl } from '@/lib/activityFormat';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import {
  countActiveObserverCampaigns,
  resolveObserverCampaignStatus,
} from '@/lib/observerCampaignStatus';
import {
  isSupabaseConfigured,
  listObserverAirdropCampaigns,
  listObserverActivityFeed,
  type ObserverAirdropCampaign,
  type ObserverClaimFeedRow,
} from '@/lib/supabase/observerRepository';
import { iconUrlForSymbol } from '@/lib/tokenIcons';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import { shortenAddress } from '@/lib/utils';
import { ActivityTypeCell } from '@/components/history/ActivityTypeCell';
import { ThemeModeToggle } from '@/components/ThemeModeToggle';
import { Button } from '@/components/ui/Button';
import { ObserverPageSkeleton } from '@/components/ui/Skeleton';
import {
  HISTORY_PAGE_SIZE,
  paginateSlice,
  TablePagination,
} from '@/components/ui/TablePagination';

const OBSERVER_CAMPAIGN_PAGE_SIZE = 6;

type CampaignStatusFilter = 'all' | 'active' | 'ended';

function CampaignTokenMark({ symbol }: { symbol?: string }) {
  const iconSrc = symbol ? iconUrlForSymbol(symbol) : null;

  if (iconSrc) {
    return <img className="observer-campaign-card__token" src={iconSrc} alt="" aria-hidden="true" />;
  }

  return (
    <span className="observer-campaign-card__token" aria-hidden="true">
      {(symbol ?? 'c').replace(/^c/i, '').slice(0, 2)}
    </span>
  );
}

function ObserverCampaignCard({
  campaign,
  selected,
  onSelect,
}: {
  campaign: ObserverAirdropCampaign;
  selected: boolean;
  onSelect: () => void;
}) {
  const status = resolveObserverCampaignStatus(campaign);

  return (
    <button
      type="button"
      className={`observer-campaign-card${selected ? ' observer-campaign-card--selected' : ''}`}
      onClick={onSelect}
      aria-pressed={selected}
    >
      <div className="observer-campaign-card__head">
        <CampaignTokenMark symbol={campaign.tokenSymbol} />
        <div>
          <strong>{campaign.tokenSymbol ?? 'Airdrop'} campaign</strong>
          <small>{shortenAddress(campaign.airdropAddress, 8, 6)}</small>
        </div>
        <span className={`admin-history-status admin-history-status--${status.tone === 'active' ? 'active' : status.tone === 'ended' ? 'complete' : 'neutral'}`}>
          {status.label}
        </span>
      </div>
      <div className="observer-campaign-card__meta">
        <span>
          {campaign.claimedCount.toLocaleString()} / {campaign.recipientCount.toLocaleString()} claimed
        </span>
        {status.detail ? <span>{status.detail}</span> : null}
      </div>
    </button>
  );
}

function ObserverClaimRow({ row }: { row: ObserverClaimFeedRow }) {
  return (
    <article className="observer-feed-table__row">
      <div className="observer-feed-table__cell" data-label="Recipient">
        <strong className="observer-feed-table__recipient-value">{row.recipientMasked}</strong>
      </div>
      <div className="observer-feed-table__cell" data-label="Type">
        <ActivityTypeCell type={row.claimType === 'disperse' ? 'disperse' : 'airdrop'} />
      </div>
      <div className="observer-feed-table__cell observer-feed-table__amount" data-label="Amount">
        {row.claimType === 'disperse' && row.totalAmount != null ? (
          <>
            <strong>{formatBalanceDisplay(row.totalAmount, CONFIDENTIAL_DECIMALS)}</strong>
            {row.tokenSymbol ? <small>{row.tokenSymbol}</small> : null}
          </>
        ) : (
          <>
            <strong>••••••</strong>
            {row.tokenSymbol ? <small>{row.tokenSymbol}</small> : null}
          </>
        )}
      </div>
      <div className="observer-feed-table__cell observer-feed-table__tx" data-label="Transaction">
        <a
          href={sepoliaTxUrl(row.txHash)}
          target="_blank"
          rel="noreferrer"
          className="observer-feed-card__tx-link"
        >
          <span className="font-mono text-xs">{shortenAddress(row.txHash, 8, 6)}</span>
          <ExternalLink className="observer-feed-card__tx-icon" aria-hidden />
          <span className="sr-only">View transaction on Blockscout</span>
        </a>
      </div>
      <div className="observer-feed-table__cell observer-feed-table__date" data-label="Time">
        {formatActivityDate(row.claimedAt)}
      </div>
    </article>
  );
}

export function ObserverPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedAirdrop = searchParams.get('airdrop') ?? undefined;

  const [campaigns, setCampaigns] = useState<ObserverAirdropCampaign[]>([]);
  const [claims, setClaims] = useState<ObserverClaimFeedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedPage, setFeedPage] = useState(1);
  const [campaignPage, setCampaignPage] = useState(1);
  const [campaignFilter, setCampaignFilter] = useState<CampaignStatusFilter>('all');
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      setError('Observer feed requires Supabase to be configured.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [campaignRows, claimRows] = await Promise.all([
        listObserverAirdropCampaigns(),
        listObserverActivityFeed({
          airdropAddress: selectedAirdrop as `0x${string}` | undefined,
          limit: 200,
        }),
      ]);
      setCampaigns(campaignRows);
      setClaims(claimRows);
      setFeedPage(1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load observer feed.');
    } finally {
      setLoading(false);
    }
  }, [selectedAirdrop]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedCampaign = useMemo(
    () => campaigns.find((c) => c.airdropAddress.toLowerCase() === selectedAirdrop?.toLowerCase()),
    [campaigns, selectedAirdrop],
  );

  const campaignCounts = useMemo(() => {
    let active = 0;
    let ended = 0;
    for (const campaign of campaigns) {
      if (resolveObserverCampaignStatus(campaign).tone === 'active') active += 1;
      else ended += 1;
    }
    return { all: campaigns.length, active, ended };
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    if (campaignFilter === 'all') return campaigns;
    return campaigns.filter((campaign) => {
      const isActive = resolveObserverCampaignStatus(campaign).tone === 'active';
      return campaignFilter === 'active' ? isActive : !isActive;
    });
  }, [campaigns, campaignFilter]);

  useEffect(() => {
    setCampaignPage(1);
  }, [campaignFilter]);

  useEffect(() => {
    if (!selectedAirdrop) return;
    const idx = filteredCampaigns.findIndex(
      (campaign) => campaign.airdropAddress.toLowerCase() === selectedAirdrop.toLowerCase(),
    );
    if (idx >= 0) {
      setCampaignPage(Math.floor(idx / OBSERVER_CAMPAIGN_PAGE_SIZE) + 1);
    }
  }, [selectedAirdrop, filteredCampaigns]);

  const stats = useMemo(() => {
    const totalClaims = campaigns.reduce((sum, c) => sum + c.claimedCount, 0);
    const totalRecipients = campaigns.reduce((sum, c) => sum + c.recipientCount, 0);
    return {
      campaignCount: campaigns.length,
      activeCampaigns: countActiveObserverCampaigns(campaigns),
      totalClaims: selectedCampaign ? selectedCampaign.claimedCount : totalClaims,
      totalRecipients: selectedCampaign ? selectedCampaign.recipientCount : totalRecipients,
    };
  }, [campaigns, selectedCampaign]);

  const paginatedClaims = paginateSlice(claims, feedPage, HISTORY_PAGE_SIZE);
  const paginatedCampaigns = paginateSlice(
    filteredCampaigns,
    campaignPage,
    OBSERVER_CAMPAIGN_PAGE_SIZE,
  );

  const selectCampaign = (airdropAddress?: string) => {
    if (!airdropAddress) {
      setSearchParams({});
      return;
    }
    setSearchParams({ airdrop: airdropAddress });
  };

  return (
    <div className="observer-page-shell min-h-[100dvh] bg-[var(--color-bg-light)]">
      <header className="observer-page-header glass-card">
        <div className="observer-page-header__inner">
          <button
            type="button"
            className="observer-page-header__back"
            onClick={() => navigate('/')}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} size={18} />
            <span className="observer-page-header__back-text">Back to landing</span>
          </button>
          <div className="observer-page-header__brand">
            <span className="landing-brand__mark" aria-hidden="true" />
            <div>
              <strong>ConfiDrop</strong>
              <span>Observer mode</span>
            </div>
          </div>
          <div className="observer-page-header__launch">
            <ThemeModeToggle />
            <Link to="/">
              <Button size="sm">Launch app</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="observer-page-main">
        <section className="observer-page-hero">
          <p className="landing-kicker">
            <HugeiconsIcon icon={ViewIcon} size={16} />
            Public claim activity
          </p>
          <h1>Watch confidential airdrops unfold — without connecting a wallet.</h1>
          <p>
            Recipients stay masked, allocation amounts stay encrypted, and every claim still links to
            a verifiable Sepolia transaction. Observers see activity, not the cap table.
          </p>
        </section>

        {loading ? (
          <ObserverPageSkeleton />
        ) : error ? (
          <div className="observer-page-empty glass-card">
            <p>{error}</p>
            <Button variant="secondary" onClick={() => void loadData()}>
              Retry
            </Button>
          </div>
        ) : (
          <>
            <div className="admin-history-stats observer-page-stats">
              <div>
                <span>{selectedCampaign ? 'Campaign status' : 'Active campaigns'}</span>
                <strong>
                  {selectedCampaign
                    ? resolveObserverCampaignStatus(selectedCampaign).label
                    : stats.activeCampaigns.toLocaleString()}
                </strong>
                {selectedCampaign ? (
                  <small>{resolveObserverCampaignStatus(selectedCampaign).detail}</small>
                ) : null}
              </div>
              <div>
                <span>Claims recorded</span>
                <strong>{stats.totalClaims.toLocaleString()}</strong>
              </div>
              <div>
                <span>Encrypted allocations</span>
                <strong className="admin-history-stats__masked-dots">••••••</strong>
                <small>{stats.totalRecipients.toLocaleString()} recipients indexed</small>
              </div>
            </div>

            {campaigns.length > 0 ? (
              <section className="observer-campaigns-section">
                <div className="observer-section__header">
                  <h2>Campaigns</h2>
                  <p>Select a campaign to filter the live claim feed, or browse all activity.</p>
                </div>
                <div className="observer-campaigns-toolbar">
                  <button
                    type="button"
                    className={`observer-campaign-chip${!selectedAirdrop ? ' observer-campaign-chip--active' : ''}`}
                    onClick={() => selectCampaign()}
                  >
                    All activity
                  </button>
                  <button
                    type="button"
                    className={`observer-campaign-chip${campaignFilter === 'all' ? ' observer-campaign-chip--active' : ''}`}
                    onClick={() => setCampaignFilter('all')}
                  >
                    All campaigns ({campaignCounts.all})
                  </button>
                  <button
                    type="button"
                    className={`observer-campaign-chip${campaignFilter === 'active' ? ' observer-campaign-chip--active' : ''}`}
                    onClick={() => setCampaignFilter('active')}
                  >
                    Active ({campaignCounts.active})
                  </button>
                  <button
                    type="button"
                    className={`observer-campaign-chip${campaignFilter === 'ended' ? ' observer-campaign-chip--active' : ''}`}
                    onClick={() => setCampaignFilter('ended')}
                  >
                    Ended ({campaignCounts.ended})
                  </button>
                </div>

                {filteredCampaigns.length === 0 ? (
                  <div className="observer-page-empty glass-card">
                    <p>No {campaignFilter === 'all' ? '' : `${campaignFilter} `}campaigns to show.</p>
                    {campaignFilter !== 'all' ? (
                      <Button variant="secondary" size="sm" onClick={() => setCampaignFilter('all')}>
                        Show all campaigns
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <div className="observer-campaigns-panel">
                    <div className="observer-campaigns-grid">
                      {paginatedCampaigns.map((campaign) => (
                        <ObserverCampaignCard
                          key={campaign.airdropAddress}
                          campaign={campaign}
                          selected={
                            campaign.airdropAddress.toLowerCase() === selectedAirdrop?.toLowerCase()
                          }
                          onSelect={() => selectCampaign(campaign.airdropAddress)}
                        />
                      ))}
                    </div>
                    <TablePagination
                      page={campaignPage}
                      totalItems={filteredCampaigns.length}
                      pageSize={OBSERVER_CAMPAIGN_PAGE_SIZE}
                      onPageChange={setCampaignPage}
                    />
                  </div>
                )}
              </section>
            ) : null}

            <section className="observer-feed-section">
              <div className="observer-section__header">
                <h2>{selectedCampaign ? 'Campaign claim feed' : 'Live activity feed'}</h2>
                <p>
                  {selectedCampaign
                    ? `On-chain claims for ${shortenAddress(
                        selectedCampaign.airdropAddress,
                        8,
                        6,
                      )}. Amounts remain encrypted.`
                    : 'Recent confidential airdrop claims and disperse payouts across indexed ConfiDrop programs.'}
                </p>
              </div>

              {claims.length === 0 ? (
                <div className="observer-page-empty glass-card">
                  <p>No activity recorded yet{selectedCampaign ? ' for this campaign' : ''}.</p>
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    {selectedCampaign
                      ? 'When recipients claim through ConfiDrop, their transaction hash and masked wallet will appear here.'
                      : 'Airdrop claims show masked wallets with encrypted amounts. Disperse payouts show wallet counts and the total sent per transaction.'}
                  </p>
                </div>
              ) : (
                <div className="observer-feed-table admin-history-table">
                  <div className="observer-feed-table__head">
                    <span>Recipient</span>
                    <span>Type</span>
                    <span>Amount</span>
                    <span>Transaction</span>
                    <span>{selectedCampaign ? 'Claimed' : 'Time'}</span>
                  </div>
                  {paginatedClaims.map((row) => (
                    <ObserverClaimRow key={row.id} row={row} />
                  ))}
                  <TablePagination
                    page={feedPage}
                    totalItems={claims.length}
                    pageSize={HISTORY_PAGE_SIZE}
                    onPageChange={setFeedPage}
                  />
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
