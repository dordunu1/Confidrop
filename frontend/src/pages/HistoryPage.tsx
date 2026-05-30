import { useCallback, useEffect, useState } from 'react';
import type { Address } from 'viem';
import { useAccount } from 'wagmi';
import { HugeiconsIcon } from '@hugeicons/react';
import { AccessIcon } from '@hugeicons/core-free-icons';
import toast from 'react-hot-toast';
import { FLOW_PAGE_CLASS } from '@/lib/pageLayout';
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
import {
  listAdminDisperses,
  type AdminDisperseRow,
} from '@/lib/supabase/disperseRepository';
import { shortenAddress } from '@/lib/utils';
import { ActivityTokenCell } from '@/components/history/ActivityTokenCell';
import { AdminClaimLinkActions } from '@/components/history/AdminClaimLinkActions';
import { AdminTokenCell } from '@/components/history/AdminTokenCell';
import { useDecryptHandle } from '@/hooks/useDecryptHandle';
import { WalletGate } from '@/components/wizard/WalletGate';
import { SepoliaGate } from '@/components/wizard/SepoliaGate';
import { ZamaGate } from '@/components/wizard/ZamaGate';
import { ClaimLookupSkeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';

function TypeBadge({ type }: { type: ClaimActivityRow['claimType'] }) {
  const label = type === 'airdrop' ? 'Airdrop' : 'Vesting';
  return (
    <span className="inline-block border border-[var(--color-border-light)] px-2 py-0.5 text-xs font-semibold uppercase tracking-wide">
      {label}
    </span>
  );
}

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

  const hasAdminActivity =
    adminCampaigns.length > 0 || adminVestings.length > 0 || adminDisperses.length > 0;

  return (
    <div className={FLOW_PAGE_CLASS}>
      <section className="hero-gradient p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
          Activity
        </p>
        <h1 className="mt-2 text-3xl font-semibold">History</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {hasAdminActivity
            ? 'Claims you received as a recipient, and airdrops, vesting, or disperses you created. Amounts stay encrypted until you reveal them with your wallet.'
            : 'Successful airdrop and vesting claims for this wallet. Amounts stay encrypted until you reveal them with your wallet.'}
        </p>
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
                    <div className="mt-4 border border-[var(--color-border-light)] bg-[var(--color-surface)] px-6 py-16 text-center sm:py-20">
                      <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                        No claims recorded yet
                      </p>
                      <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
                        After you claim an airdrop or vesting schedule, it will appear here
                        automatically.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 overflow-x-auto border border-[var(--color-border-light)]">
                      <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[var(--color-border-light)] bg-[var(--color-surface)]">
                            <th className="px-4 py-3 font-semibold">When</th>
                            <th className="px-4 py-3 font-semibold">Type</th>
                            <th className="px-4 py-3 font-semibold">Token</th>
                            <th className="px-4 py-3 font-semibold">Amount</th>
                            <th className="px-4 py-3 font-semibold">Reference</th>
                            <th className="px-4 py-3 font-semibold">Transaction</th>
                          </tr>
                        </thead>
                        <tbody>
                          {claimRows.map((row) => (
                            <tr
                              key={row.id}
                              className="border-b border-[var(--color-border-light)] last:border-b-0"
                            >
                              <td className="px-4 py-3 whitespace-nowrap text-[var(--color-text-secondary)]">
                                {formatActivityDate(row.claimedAt)}
                              </td>
                              <td className="px-4 py-3">
                                <TypeBadge type={row.claimType} />
                              </td>
                              <td className="px-4 py-3">
                                <ActivityTokenCell row={row} />
                              </td>
                              <td className="px-4 py-3">
                                <ActivityAmountCell row={row} />
                              </td>
                              <td className="max-w-[200px] truncate px-4 py-3 font-mono text-xs">
                                {shortenAddress(activityReferenceLabel(row), 8, 6)}
                              </td>
                              <td className="px-4 py-3">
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
                    </div>
                  )}
                </section>

                {hasAdminActivity ? (
                <section>
                  <h2 className="text-lg font-semibold">Activity you created</h2>
                  <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                    Airdrops, vesting schedules, and confidential disperses from this wallet.
                  </p>
                    <div className="mt-4 space-y-4">
                      {adminCampaigns.length > 0 ? (
                        <div className="overflow-x-auto border border-[var(--color-border-light)]">
                          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                            <thead>
                              <tr className="border-b border-[var(--color-border-light)] bg-[var(--color-surface)]">
                                <th className="px-4 py-3 font-semibold">Created</th>
                                <th className="px-4 py-3 font-semibold">Type</th>
                                <th className="px-4 py-3 font-semibold">Token</th>
                                <th className="px-4 py-3 font-semibold">Campaign</th>
                                <th className="px-4 py-3 font-semibold">Claims</th>
                                <th className="px-4 py-3 font-semibold">Link</th>
                              </tr>
                            </thead>
                            <tbody>
                              {adminCampaigns.map((row) => (
                                <tr
                                  key={row.airdropAddress}
                                  className="border-b border-[var(--color-border-light)] last:border-b-0"
                                >
                                  <td className="px-4 py-3 whitespace-nowrap text-[var(--color-text-secondary)]">
                                    {formatActivityDate(row.createdAt)}
                                  </td>
                                  <td className="px-4 py-3">Airdrop</td>
                                  <td className="px-4 py-3">
                                    <AdminTokenCell symbol={row.tokenSymbol} />
                                  </td>
                                  <td className="px-4 py-3 font-mono text-xs">
                                    {shortenAddress(row.airdropAddress, 8, 6)}
                                  </td>
                                  <td className="px-4 py-3">{row.claimCount}</td>
                                  <td className="px-4 py-3 align-middle whitespace-nowrap">
                                    <AdminClaimLinkActions airdropAddress={row.airdropAddress} />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}

                      {adminVestings.length > 0 ? (
                        <div className="overflow-x-auto border border-[var(--color-border-light)]">
                          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                            <thead>
                              <tr className="border-b border-[var(--color-border-light)] bg-[var(--color-surface)]">
                                <th className="px-4 py-3 font-semibold">Created</th>
                                <th className="px-4 py-3 font-semibold">Type</th>
                                <th className="px-4 py-3 font-semibold">Token</th>
                                <th className="px-4 py-3 font-semibold">Manager</th>
                                <th className="px-4 py-3 font-semibold">Recipient</th>
                                <th className="px-4 py-3 font-semibold">Vesting ID</th>
                              </tr>
                            </thead>
                            <tbody>
                              {adminVestings.map((row) => (
                                <tr
                                  key={`${row.managerAddress}-${row.vestingId}`}
                                  className="border-b border-[var(--color-border-light)] last:border-b-0"
                                >
                                  <td className="px-4 py-3 whitespace-nowrap text-[var(--color-text-secondary)]">
                                    {formatActivityDate(row.createdAt)}
                                  </td>
                                  <td className="px-4 py-3">Vesting</td>
                                  <td className="px-4 py-3">
                                    <AdminTokenCell symbol={row.tokenSymbol} />
                                  </td>
                                  <td className="px-4 py-3 font-mono text-xs">
                                    {shortenAddress(row.managerAddress, 8, 6)}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-xs">
                                    {shortenAddress(row.recipient, 8, 6)}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-xs">
                                    {shortenAddress(row.vestingId, 8, 6)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}

                      {adminDisperses.length > 0 ? (
                        <div className="overflow-x-auto border border-[var(--color-border-light)]">
                          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                            <thead>
                              <tr className="border-b border-[var(--color-border-light)] bg-[var(--color-surface)]">
                                <th className="px-4 py-3 font-semibold">Created</th>
                                <th className="px-4 py-3 font-semibold">Type</th>
                                <th className="px-4 py-3 font-semibold">Token</th>
                                <th className="px-4 py-3 font-semibold">Recipients</th>
                                <th className="px-4 py-3 font-semibold">Total sent</th>
                                <th className="px-4 py-3 font-semibold">Transaction</th>
                              </tr>
                            </thead>
                            <tbody>
                              {adminDisperses.map((row) => (
                                <tr
                                  key={row.txHash}
                                  className="border-b border-[var(--color-border-light)] last:border-b-0"
                                >
                                  <td className="px-4 py-3 whitespace-nowrap text-[var(--color-text-secondary)]">
                                    {formatActivityDate(row.createdAt)}
                                  </td>
                                  <td className="px-4 py-3">Disperse</td>
                                  <td className="px-4 py-3">
                                    <AdminTokenCell symbol={row.tokenSymbol} />
                                  </td>
                                  <td className="px-4 py-3">{row.recipientCount}</td>
                                  <td className="px-4 py-3 font-medium tabular-nums">
                                    {formatBalanceDisplay(row.totalAmount, CONFIDENTIAL_DECIMALS)}
                                    {row.tokenSymbol ? ` ${row.tokenSymbol}` : ''}
                                  </td>
                                  <td className="px-4 py-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <a
                                        href={sepoliaTxUrl(row.txHash)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="font-mono text-xs underline underline-offset-2"
                                      >
                                        {shortenAddress(row.txHash, 8, 6)}
                                      </a>
                                      <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => {
                                          void navigator.clipboard
                                            .writeText(row.txHash)
                                            .then(
                                              () => toast.success('Transaction hash copied'),
                                              () => toast.error('Could not copy'),
                                            );
                                        }}
                                      >
                                        Copy
                                      </Button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}
                    </div>
                </section>
                ) : null}
              </div>
            )}
          </ZamaGate>
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
