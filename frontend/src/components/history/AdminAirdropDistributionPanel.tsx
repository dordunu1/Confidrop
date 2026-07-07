import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Address } from 'viem';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';
import { useAirdropIsPaused, useSetPaused } from '@tokenops/sdk/fhe-airdrop/react';
import { AdminOverviewAddressField } from '@/components/history/AdminOverviewAddressField';
import { AdminClaimLinkActions } from '@/components/history/AdminClaimLinkActions';
import { Button } from '@/components/ui/Button';
import {
  paginateSlice,
  TablePagination,
  totalPagesFor,
} from '@/components/ui/TablePagination';
import { useAirdropTokenMeta } from '@/hooks/useAirdropTokenMeta';
import {
  fetchAirdropRecoveryStatus,
  isIssueApiConfigured,
  setAirdropClaimsPaused,
  type AirdropRecoveryStatus,
} from '@/lib/api/airdropWithdrawClient';
import { isSplitClaimAdmin } from '@/lib/airdropClaimAdmin';
import { humanizeError } from '@/lib/humanizeError';
import { listClaimsForCampaign } from '@/lib/claimStorage';
import {
  fetchAdminAirdropClaimProgress,
  type AdminAirdropCampaign,
} from '@/lib/supabase/adminRepository';
import { shortenAddress } from '@/lib/utils';

const RECIPIENTS_PAGE_SIZE = 25;

function friendlyPauseError(message: string): string {
  if (/404|not found/i.test(message)) {
    return 'Pause API is not on the contracting server yet. Redeploy the server, then confirm VITE_ISSUE_API_URL points to it.';
  }
  if (/execution reverted|access control|missing role/i.test(message)) {
    return 'Your connected wallet is not the on-chain claim admin. With split admin (Ledger + backend), pause is signed by the contracting server — confirm VITE_ISSUE_API_URL is set.';
  }
  return message;
}

function formatWindowEnd(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function claimsStatusLabel(
  status: AirdropRecoveryStatus | null,
  loading: boolean,
  hasWithdrawn: boolean,
  isPaused: boolean,
): string {
  if (loading) return 'Checking…';
  if (hasWithdrawn) return 'Withdrawn';
  if (isPaused) return 'Paused';
  if (!status) return 'Unknown';
  if (status.isClaimWindowActive) return 'Open';
  if (status.hasClaimEnded) return 'Closed';
  return 'Pending';
}

type Props = {
  campaign: AdminAirdropCampaign;
  adminAddress: Address;
  /** Full-page layout with paginated recipient table; default is compact (legacy inline). */
  layout?: 'compact' | 'page';
};

export function AdminAirdropDistributionPanel({
  campaign,
  adminAddress,
  layout = 'compact',
}: Props) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AirdropRecoveryStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [claimProgress, setClaimProgress] = useState<{
    recipientCount: number;
    claimedCount: number;
  } | null>(null);
  const [recipientsPage, setRecipientsPage] = useState(1);
  const [pausePending, setPausePending] = useState(false);

  const useServerPause = isIssueApiConfigured();
  const splitAdmin = isSplitClaimAdmin(adminAddress);

  const { data: isPaused = false } = useAirdropIsPaused({ address: campaign.airdropAddress });
  const setPausedMutation = useSetPaused({ address: campaign.airdropAddress });

  const { tokenAddress, symbol, label, isLoading: tokenLoading } = useAirdropTokenMeta(
    campaign.airdropAddress,
    campaign.tokenSymbol,
  );

  const savedClaims = useMemo(
    () => listClaimsForCampaign(campaign.airdropAddress),
    [campaign.airdropAddress],
  );

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const [recovery, progress] = await Promise.all([
        isIssueApiConfigured() ? fetchAirdropRecoveryStatus(campaign.airdropAddress) : null,
        fetchAdminAirdropClaimProgress(adminAddress, campaign.airdropAddress),
      ]);
      setStatus(recovery);
      setClaimProgress(progress);
    } catch {
      setStatus(null);
    } finally {
      setStatusLoading(false);
    }
  }, [adminAddress, campaign.airdropAddress]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    setRecipientsPage((page) =>
      Math.min(page, totalPagesFor(savedClaims.length, RECIPIENTS_PAGE_SIZE)),
    );
  }, [savedClaims.length]);

  const hasWithdrawn = Boolean(
    campaign.hasWithdrawn || status?.withdrawal.hasWithdrawn,
  );
  const claimsLabel = claimsStatusLabel(status, statusLoading, hasWithdrawn, isPaused);
  const claimPercent =
    claimProgress && claimProgress.recipientCount > 0
      ? Math.round((claimProgress.claimedCount / claimProgress.recipientCount) * 100)
      : 0;

  const isPageLayout = layout === 'page';
  const visibleClaims = isPageLayout
    ? paginateSlice(savedClaims, recipientsPage, RECIPIENTS_PAGE_SIZE)
    : savedClaims.slice(0, 8);

  const onTogglePause = async () => {
    const nextPaused = !isPaused;
    try {
      toast.loading(nextPaused ? 'Pausing claims…' : 'Unpausing claims…', { id: 'airdrop-pause' });
      if (useServerPause) {
        setPausePending(true);
        await setAirdropClaimsPaused({
          airdropAddress: campaign.airdropAddress,
          paused: nextPaused,
        });
      } else if (splitAdmin) {
        throw new Error(
          'Claim admin runs on the contracting server. Set VITE_ISSUE_API_URL so pause can be signed with the backend key.',
        );
      } else {
        await setPausedMutation.mutateAsync({ paused: nextPaused });
      }
      void queryClient.invalidateQueries({ queryKey: ['tokenops-sdk', 'fhe-airdrop'] });
      void loadStatus();
      toast.success(
        nextPaused ? 'Claims paused — recipients cannot claim' : 'Claims unpaused',
        { id: 'airdrop-pause' },
      );
    } catch (e) {
      toast.error(friendlyPauseError(humanizeError(e)), { id: 'airdrop-pause' });
    } finally {
      setPausePending(false);
    }
  };

  return (
    <div
      className={
        isPageLayout ? 'admin-distribution-panel admin-distribution-panel--page' : 'admin-distribution-panel'
      }
    >
      <div className="admin-distribution-overview">
        <p className="admin-distribution-overview__title">Overview</p>
        <div className="admin-distribution-overview__grid">
          <AdminOverviewAddressField
            label="Confidential token"
            value={tokenLoading ? undefined : tokenAddress}
          />
          <AdminOverviewAddressField
            label="Pool / contract"
            value={campaign.airdropAddress}
          />
          <AdminOverviewAddressField label="Creator" value={adminAddress} />
          <div className="admin-distribution-overview__field">
            <p className="admin-distribution-overview__label">Claim closes</p>
            <span className="admin-distribution-overview__text">
              {statusLoading
                ? 'Checking…'
                : status
                  ? formatWindowEnd(status.endTime)
                  : '—'}
            </span>
          </div>
          <div className="admin-distribution-overview__field">
            <p className="admin-distribution-overview__label">Claims</p>
            <span
              className={`admin-distribution-overview__status admin-distribution-overview__status--${
                claimsLabel === 'Open'
                  ? 'open'
                  : claimsLabel === 'Closed' || claimsLabel === 'Withdrawn' || claimsLabel === 'Paused'
                    ? 'closed'
                    : 'neutral'
              }`}
            >
              {claimsLabel}
            </span>
          </div>
          <div className="admin-distribution-overview__field">
            <p className="admin-distribution-overview__label">Token</p>
            <span className="admin-distribution-overview__text">
              {label ?? symbol ?? campaign.tokenSymbol ?? '—'}
            </span>
          </div>
        </div>
      </div>

      {claimProgress && claimProgress.recipientCount > 0 ? (
        <div className="admin-distribution-panel__progress">
          <div className="mb-2 flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
              Recipient claims
            </span>
            <span className="tabular-nums text-[var(--color-text-secondary)]">
              {claimProgress.claimedCount} / {claimProgress.recipientCount} · {claimPercent}%
            </span>
          </div>
          <div className="confidrop-issue-progress__track">
            <div
              className="confidrop-issue-progress__fill"
              style={{ width: `${claimPercent}%` }}
            />
          </div>
        </div>
      ) : null}

      {savedClaims.length > 0 ? (
        <div className="admin-distribution-panel__recipients">
          <p className="admin-distribution-panel__section-title">
            Issued recipients ({savedClaims.length})
          </p>
          <p className="admin-distribution-panel__section-hint">
            Allocations saved from this browser when claims were issued. Amounts stay encrypted until
            recipients reveal.
          </p>
          <div className="confidrop-table-wrap">
            <table className="recipient-preview__table admin-distribution-recipients-table">
              <thead>
                <tr>
                  {isPageLayout ? <th>#</th> : null}
                  <th>Recipient</th>
                  <th>Allocation</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visibleClaims.map((row, index) => {
                  const lineNumber = isPageLayout
                    ? (recipientsPage - 1) * RECIPIENTS_PAGE_SIZE + index + 1
                    : index + 1;
                  return (
                    <tr key={row.encryptedInput.handle}>
                      {isPageLayout ? (
                        <td className="recipient-preview__line tabular-nums">{lineNumber}</td>
                      ) : null}
                      <td className="recipient-preview__address" title={row.recipient}>
                        {shortenAddress(row.recipient, 8, 6)}
                      </td>
                      <td className="recipient-preview__amount">{row.amount || '••••••'}</td>
                      <td>
                        <span className="recipient-preview__status recipient-preview__status--ready">
                          Ready
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {isPageLayout ? (
              <TablePagination
                page={recipientsPage}
                totalItems={savedClaims.length}
                pageSize={RECIPIENTS_PAGE_SIZE}
                onPageChange={setRecipientsPage}
              />
            ) : null}
          </div>
          {!isPageLayout && savedClaims.length > 8 ? (
            <p className="admin-distribution-panel__section-hint mt-2">
              + {savedClaims.length - 8} more recipient{savedClaims.length - 8 === 1 ? '' : 's'} —{' '}
              <Link
                to={`/history/airdrop/${campaign.airdropAddress}`}
                className="font-semibold underline underline-offset-2"
              >
                open full campaign
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="admin-distribution-panel__actions">
        <Button
          size="sm"
          variant={isPaused ? 'secondary' : 'primary'}
          loading={pausePending || setPausedMutation.isPending}
          onClick={() => void onTogglePause()}
        >
          {isPaused ? 'Unpause claims' : 'Pause claims'}
        </Button>
        <Link to={`/withdraw?airdrop=${campaign.airdropAddress}`}>
          <Button size="sm" variant="secondary">
            Extend window / withdraw
          </Button>
        </Link>
        <AdminClaimLinkActions airdropAddress={campaign.airdropAddress} />
      </div>
    </div>
  );
}
