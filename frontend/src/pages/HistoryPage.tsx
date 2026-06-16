import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';
import { useAccount } from 'wagmi';
import { HugeiconsIcon } from '@hugeicons/react';
import { AccessIcon } from '@hugeicons/core-free-icons';
import toast from 'react-hot-toast';
import {
  activityReferenceLabel,
  formatActivityDate,
  sepoliaTxUrl,
} from '@/lib/activityFormat';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { humanizeError } from '@/lib/humanizeError';
import {
  isSupabaseConfigured,
  listClaimActivityForRecipient,
  type ClaimActivityRow,
} from '@/lib/supabase/activityRepository';
import {
  listAdminAirdropCampaigns,
  listAdminVestingSchedules,
  type AdminAirdropCampaign,
  type AdminVestingSchedule,
} from '@/lib/supabase/adminRepository';
import { listAdminDisperses, type AdminDisperseRow } from '@/lib/supabase/disperseRepository';
import { shortenAddress } from '@/lib/utils';
import { AdminCreatedActivitySection } from '@/components/history/AdminCreatedActivitySection';
import { AdminAirdropRecoverySection } from '@/components/history/AdminAirdropRecoverySection';
import { ActivityTokenCell } from '@/components/history/ActivityTokenCell';
import { ActivityTypeCell } from '@/components/history/ActivityTypeCell';
import { useDecryptHandle } from '@/hooks/useDecryptHandle';
import { WalletGate } from '@/components/wizard/WalletGate';
import { SepoliaGate } from '@/components/wizard/SepoliaGate';
import { ZamaGate } from '@/components/wizard/ZamaGate';
import { ClaimLookupSkeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import {
  HISTORY_PAGE_SIZE,
  paginateSlice,
  TablePagination,
  totalPagesFor,
} from '@/components/ui/TablePagination';

const HISTORY_PAGE_CLASS = 'mx-auto w-full max-w-6xl';
const HISTORY_TABLE_CLASS = 'w-full min-w-[800px] border-collapse text-left text-sm';
const HISTORY_TH_CLASS = 'px-5 py-3.5 font-semibold';
const HISTORY_TD_CLASS = 'px-5 py-3.5 align-middle';

function ActivityAmountCell({ row }: { row: ClaimActivityRow }) {
  const { decrypt, isDecrypting } = useDecryptHandle();
  const [amount, setAmount] = useState<bigint | null | undefined>(undefined);

  const contractAddress =
    row.claimType === 'airdrop' ? row.airdropAddress : row.managerAddress;
  const handle = row.encryptedHandle;

  if (!handle || !contractAddress) {
    return <span className="text-[var(--color-text-tertiary)]">—</span>;
  }

  if (amount !== undefined) {
    if (amount === null) {
      return <span className="text-[var(--color-text-tertiary)]">Unavailable</span>;
    }
    return (
      <span className="font-medium tabular-nums">
        {formatBalanceDisplay(amount, CONFIDENTIAL_DECIMALS)}
        {row.tokenSymbol ? ` ${row.tokenSymbol}` : ''}
      </span>
    );
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      loading={isDecrypting}
      onClick={() => {
        void (async () => {
          try {
            const plain = await decrypt({ handle, contractAddress: contractAddress as Address });
            setAmount(plain);
          } catch (e) {
            toast.error(humanizeError(e));
          }
        })();
      }}
    >
      <HugeiconsIcon icon={AccessIcon} size={14} className="mr-1 inline" />
      Reveal
    </Button>
  );
}

export function HistoryPage() {
  const { address } = useAccount();
  const [claimRows, setClaimRows] = useState<ClaimActivityRow[]>([]);
  const [adminCampaigns, setAdminCampaigns] = useState<AdminAirdropCampaign[]>([]);
  const [adminVestings, setAdminVestings] = useState<AdminVestingSchedule[]>([]);
  const [adminDisperses, setAdminDisperses] = useState<AdminDisperseRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [claimsPage, setClaimsPage] = useState(1);
  const [adminCreatedPage, setAdminCreatedPage] = useState(1);

  const load = useCallback(async () => {
    if (!address || !isSupabaseConfigured()) {
      setClaimRows([]);
      setAdminCampaigns([]);
      setAdminVestings([]);
      setAdminDisperses([]);
      return;
    }
    setLoading(true);
    try {
      const [claims, campaigns, vestings, disperses] = await Promise.all([
        listClaimActivityForRecipient(address),
        listAdminAirdropCampaigns(address),
        listAdminVestingSchedules(address),
        listAdminDisperses(address),
      ]);
      setClaimRows(claims);
      setAdminCampaigns(campaigns);
      setAdminVestings(vestings);
      setAdminDisperses(disperses);
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setClaimsPage(1);
    setAdminCreatedPage(1);
  }, [address]);

  useEffect(() => {
    setClaimsPage((page) => Math.min(page, totalPagesFor(claimRows.length, HISTORY_PAGE_SIZE)));
  }, [claimRows.length]);

  const adminActivityCount =
    adminCampaigns.length + adminVestings.length + adminDisperses.length;

  useEffect(() => {
    setAdminCreatedPage((page) => Math.min(page, totalPagesFor(adminActivityCount, HISTORY_PAGE_SIZE)));
  }, [adminActivityCount]);

  const paginatedClaimRows = useMemo(
    () => paginateSlice(claimRows, claimsPage, HISTORY_PAGE_SIZE),
    [claimRows, claimsPage],
  );

  const hasAdminActivity =
    adminCampaigns.length > 0 || adminVestings.length > 0 || adminDisperses.length > 0;

  return (
    <div className={HISTORY_PAGE_CLASS}>
      <section className="hero-gradient app-illustrated-hero app-illustrated-hero--history">
        <div className="app-illustrated-hero__copy">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Activity
          </p>
          <h1 className="mt-2 text-3xl font-semibold">History</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {hasAdminActivity
              ? 'Claims you received as a recipient, and airdrops, vesting, or disperses you created. Amounts stay encrypted until you reveal them with your wallet.'
              : 'Successful airdrop and vesting claims for this wallet. Amounts stay encrypted until you reveal them with your wallet.'}
          </p>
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
                Activity history is not available on this deployment.
              </p>
            ) : loading ? (
              <div className="mt-8">
                <ClaimLookupSkeleton />
              </div>
            ) : (
              <div className="mt-8 space-y-10">
                <section>
                  <h2 className="text-lg font-semibold">Claims received</h2>
                  <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                    Successful airdrop and vesting claims for this wallet.
                  </p>
                  {claimRows.length === 0 ? (
                    <div className="mt-4 confidrop-panel px-6 py-16 text-center sm:py-20">
                      <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                        No claims recorded yet
                      </p>
                      <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
                        After you claim an airdrop or vesting schedule, it will appear here
                        automatically.
                      </p>
                    </div>
                  ) : (
                    <div className="confidrop-table-wrap">
                      <table className={HISTORY_TABLE_CLASS}>
                        <thead>
                          <tr className="border-b border-[var(--color-border-light)] bg-[var(--color-surface)]">
                            <th className={HISTORY_TH_CLASS}>When</th>
                            <th className={HISTORY_TH_CLASS}>Type</th>
                            <th className={HISTORY_TH_CLASS}>Token</th>
                            <th className={HISTORY_TH_CLASS}>Amount</th>
                            <th className={HISTORY_TH_CLASS}>Reference</th>
                            <th className={HISTORY_TH_CLASS}>Transaction</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedClaimRows.map((row) => (
                            <tr
                              key={row.id}
                              className="border-b border-[var(--color-border-light)] last:border-b-0"
                            >
                              <td
                                className={`${HISTORY_TD_CLASS} whitespace-nowrap text-[var(--color-text-secondary)]`}
                              >
                                {formatActivityDate(row.claimedAt)}
                              </td>
                              <td className={HISTORY_TD_CLASS}>
                                <ActivityTypeCell type={row.claimType} />
                              </td>
                              <td className={HISTORY_TD_CLASS}>
                                <ActivityTokenCell row={row} />
                              </td>
                              <td className={HISTORY_TD_CLASS}>
                                <ActivityAmountCell row={row} />
                              </td>
                              <td
                                className={`${HISTORY_TD_CLASS} max-w-[220px] truncate font-mono text-xs`}
                              >
                                {shortenAddress(activityReferenceLabel(row), 8, 6)}
                              </td>
                              <td className={HISTORY_TD_CLASS}>
                                <a
                                  href={sepoliaTxUrl(row.txHash)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-mono text-xs underline underline-offset-2"
                                >
                                  {shortenAddress(row.txHash, 8, 6)}
                                </a>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <TablePagination
                        page={claimsPage}
                        totalItems={claimRows.length}
                        pageSize={HISTORY_PAGE_SIZE}
                        onPageChange={setClaimsPage}
                      />
                    </div>
                  )}
                </section>

                {hasAdminActivity ? (
                  <AdminCreatedActivitySection
                    campaigns={adminCampaigns}
                    vestings={adminVestings}
                    disperses={adminDisperses}
                    page={adminCreatedPage}
                    onPageChange={setAdminCreatedPage}
                  />
                ) : null}

                <AdminAirdropRecoverySection
                  campaigns={adminCampaigns}
                  operatorAddress={address}
                />
              </div>
            )}
          </ZamaGate>
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
