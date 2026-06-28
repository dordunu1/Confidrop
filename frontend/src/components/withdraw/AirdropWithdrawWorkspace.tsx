import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Address, Hex } from 'viem';
import toast from 'react-hot-toast';
import type { AdminAirdropCampaign } from '@/lib/supabase/adminRepository';
import { fetchAdminAirdropClaimProgress } from '@/lib/supabase/adminRepository';
import { formatActivityDateShort, sepoliaTxUrl } from '@/lib/activityFormat';
import {
  extendAirdropClaimWindow,
  fetchAirdropRecoveryStatus,
  isIssueApiConfigured,
  withdrawAirdropRemaining,
  type AirdropRecoveryStatus,
  type AirdropWithdrawRecord,
} from '@/lib/api/airdropWithdrawClient';
import { humanizeError } from '@/lib/humanizeError';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import { shortenAddress } from '@/lib/utils';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { Button } from '@/components/ui/Button';

function formatWindowEnd(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function withdrawStatusTone(
  loading: boolean,
  apiConfigured: boolean,
  statusError: string | null,
  status: AirdropRecoveryStatus | null,
  withdrawal: AirdropWithdrawRecord | null,
  withdrawTxHash: Hex | null,
): { label: string; tone: 'neutral' | 'active' | 'settled' | 'complete' } {
  if (!apiConfigured) {
    return { label: 'Server not configured', tone: 'neutral' };
  }
  if (loading) {
    return { label: 'Checking window', tone: 'neutral' };
  }
  if (statusError) {
    return { label: 'Status unavailable', tone: 'neutral' };
  }
  if (withdrawal?.hasWithdrawn || withdrawTxHash) {
    return { label: 'Withdrawn', tone: 'complete' };
  }
  if (status?.hasClaimEnded) {
    return { label: 'Ready to withdraw', tone: 'settled' };
  }
  if (status) {
    return { label: 'Claim window open', tone: 'active' };
  }
  return { label: 'Unknown', tone: 'neutral' };
}

function friendlyWithdrawError(message: string): string {
  if (/404|not found/i.test(message)) {
    return 'Withdraw API is not available on the contracting server yet. Redeploy the server with the latest withdraw routes, then confirm VITE_ISSUE_API_URL points to it.';
  }
  if (/401|unauthorized/i.test(message)) {
    return 'Withdraw API rejected the request. Check that VITE_ISSUE_API_SECRET matches ISSUE_API_SECRET on the contracting server.';
  }
  return message;
}

type Props = {
  campaign: AdminAirdropCampaign;
  operatorAddress: Address;
};

export function AirdropWithdrawPanel({ campaign, operatorAddress }: Props) {
  const [status, setStatus] = useState<AirdropRecoveryStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [withdrawing, setWithdrawing] = useState(false);
  const [extending, setExtending] = useState(false);
  const [extendDays, setExtendDays] = useState('30');
  const [extendTxHash, setExtendTxHash] = useState<Hex | null>(null);
  const [withdrawTxHash, setWithdrawTxHash] = useState<Hex | null>(null);
  const [withdrawalRecord, setWithdrawalRecord] = useState<AirdropWithdrawRecord | null>(null);
  const [claimProgress, setClaimProgress] = useState<{
    recipientCount: number;
    claimedCount: number;
  } | null>(null);

  const apiConfigured = isIssueApiConfigured();
  const symbol = campaign.tokenSymbol ?? 'Confidential token';

  const loadStatus = useCallback(async () => {
    if (!apiConfigured) {
      setLoadingStatus(false);
      return;
    }
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const [nextStatus, progress] = await Promise.all([
        fetchAirdropRecoveryStatus(campaign.airdropAddress),
        fetchAdminAirdropClaimProgress(operatorAddress, campaign.airdropAddress),
      ]);
      setStatus(nextStatus);
      setWithdrawalRecord(nextStatus.withdrawal);
      setWithdrawTxHash(nextStatus.withdrawal.txHash ?? null);
      setClaimProgress(progress);
    } catch (e) {
      setStatusError(friendlyWithdrawError(humanizeError(e)));
    } finally {
      setLoadingStatus(false);
    }
  }, [apiConfigured, campaign.airdropAddress, operatorAddress]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const onExtend = async () => {
    const days = Number.parseInt(extendDays, 10);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      toast.error('Enter a whole number of days between 1 and 365.');
      return;
    }

    setExtending(true);
    try {
      toast.loading('Extending claim window…', { id: 'airdrop-extend' });
      const result = await extendAirdropClaimWindow({
        airdropAddress: campaign.airdropAddress,
        extendDays: days,
      });
      setExtendTxHash(result.txHash);
      toast.success(`Claim window extended to ${formatWindowEnd(result.newEndTime)}`, {
        id: 'airdrop-extend',
      });
      void loadStatus();
    } catch (e) {
      toast.error(friendlyWithdrawError(humanizeError(e)), { id: 'airdrop-extend' });
    } finally {
      setExtending(false);
    }
  };

  const onWithdraw = async () => {
    setWithdrawing(true);
    try {
      toast.loading('Withdrawing unclaimed tokens…', { id: 'airdrop-withdraw' });
      const result = await withdrawAirdropRemaining({
        airdropAddress: campaign.airdropAddress,
        recipientAddress: operatorAddress,
      });
      setWithdrawTxHash(result.txHash);
      toast.success('Unclaimed tokens sent to your wallet', { id: 'airdrop-withdraw' });
      void loadStatus();
    } catch (e) {
      toast.error(friendlyWithdrawError(humanizeError(e)), { id: 'airdrop-withdraw' });
    } finally {
      setWithdrawing(false);
    }
  };

  const hasWithdrawnOnChain = Boolean(withdrawalRecord?.hasWithdrawn);
  const withdrawnRecipient = withdrawalRecord?.recipientAddress;
  const withdrawnToConnectedWallet =
    Boolean(withdrawnRecipient) &&
    withdrawnRecipient!.toLowerCase() === operatorAddress.toLowerCase();
  const displayWithdrawTxHash = withdrawTxHash ?? withdrawalRecord?.txHash ?? null;

  const canWithdraw = Boolean(
    status?.hasClaimEnded && !hasWithdrawnOnChain && !withdrawTxHash,
  );
  const canExtend = Boolean(
    apiConfigured &&
      status?.canExtendClaimWindow &&
      !hasWithdrawnOnChain &&
      !withdrawTxHash,
  );
  const statusBadge = withdrawStatusTone(
    loadingStatus,
    apiConfigured,
    statusError,
    status,
    withdrawalRecord,
    withdrawTxHash,
  );

  const claimPercent = useMemo(() => {
    if (!claimProgress || claimProgress.recipientCount <= 0) return 0;
    return Math.round((claimProgress.claimedCount / claimProgress.recipientCount) * 100);
  }, [claimProgress]);

  const claimedLabel = claimProgress
    ? `${claimProgress.claimedCount} / ${claimProgress.recipientCount}`
    : loadingStatus
      ? 'Checking…'
      : '—';

  const windowEndLabel = status
    ? formatWindowEnd(status.endTime)
    : loadingStatus
      ? 'Checking…'
      : '—';

  return (
    <div className="withdraw-campaign-panel">
      <header className="withdraw-campaign-panel__header">
        <TokenAvatar
          label={symbol}
          shielded
          iconSlug={iconSlugFromSymbol(symbol)}
          size="md"
        />
        <div className="min-w-0 flex-1">
          <h2 className="withdraw-campaign-panel__title">{symbol}</h2>
          <p
            className="withdraw-campaign-panel__address"
            title={campaign.airdropAddress}
          >
            {shortenAddress(campaign.airdropAddress, 12, 10)}
          </p>
        </div>
        <span className={`admin-history-status admin-history-status--${statusBadge.tone}`}>
          {statusBadge.label}
        </span>
      </header>

      <div className="admin-history-stats withdraw-campaign-panel__stats">
        <div>
          <span>Recipients claimed</span>
          <strong>{claimedLabel}</strong>
        </div>
        <div>
          <span>Claim window ends</span>
          <strong className="withdraw-campaign-panel__stat-date">{windowEndLabel}</strong>
        </div>
        <div>
          <span>Created</span>
          <strong>{formatActivityDateShort(campaign.createdAt)}</strong>
        </div>
      </div>

      {claimProgress && claimProgress.recipientCount > 0 ? (
        <div className="withdraw-campaign-panel__progress">
          <div className="mb-2 flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
              Claim progress
            </span>
            <span className="tabular-nums text-[var(--color-text-secondary)]">{claimPercent}%</span>
          </div>
          <div className="confidrop-issue-progress__track">
            <div
              className="confidrop-issue-progress__fill"
              style={{ width: `${claimPercent}%` }}
            />
          </div>
        </div>
      ) : null}

      <div className="withdraw-action-grid">
        {canExtend ? (
          <section className="withdraw-action-card">
            <p className="withdraw-action-card__title">Extend claim window</p>
            <p className="withdraw-action-card__body">
              Add more time for recipients to claim. Signed by the claim admin key on your
              contracting server.
              {status?.hasClaimEnded
                ? ' This will reopen claims after the previous window ended.'
                : null}
            </p>
            <div className="withdraw-action-card__controls">
              <div className="withdraw-extend-field">
                <div className="withdraw-extend-field__row">
                  <div>
                    <label className="withdraw-extend-field__label" htmlFor="extend-days">
                      Additional days
                    </label>
                    <input
                      id="extend-days"
                      className="confidrop-input withdraw-extend-field__input"
                      type="number"
                      min={1}
                      max={365}
                      value={extendDays}
                      onChange={(e) => setExtendDays(e.target.value)}
                    />
                  </div>
                  <Button
                    variant="secondary"
                    loading={extending}
                    disabled={extending || loadingStatus}
                    onClick={() => void onExtend()}
                  >
                    Extend window
                  </Button>
                </div>
                <p className="withdraw-extend-field__hint">
                  Added after the current end time (or now if already ended).
                </p>
              </div>
            </div>
            {extendTxHash ? (
              <p className="withdraw-action-card__success">
                Extension submitted.{' '}
                <a
                  href={sepoliaTxUrl(extendTxHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2"
                >
                  View transaction
                </a>
              </p>
            ) : null}
          </section>
        ) : null}

        <section
          className="withdraw-action-card withdraw-action-card--primary"
          data-span={canExtend ? undefined : 'full'}
        >
          <p className="withdraw-action-card__title">Withdraw unclaimed tokens</p>

          {!apiConfigured ? (
            <p className="withdraw-action-card__body">
              Set <span className="font-mono text-xs">VITE_ISSUE_API_URL</span> on this deployment
              to enable withdrawals.
            </p>
          ) : loadingStatus ? (
            <p className="withdraw-action-card__body">Checking claim window…</p>
          ) : statusError ? (
            <p className="withdraw-action-card__body text-[var(--color-error)]">{statusError}</p>
          ) : status && !status.hasClaimEnded ? (
            <p className="withdraw-action-card__body">
              The claim window is still open. You can withdraw remaining confidential tokens after
              it closes on {formatWindowEnd(status.endTime)}.
            </p>
          ) : hasWithdrawnOnChain ? (
            <p className="withdraw-action-card__body text-[var(--color-success)]">
              This campaign was already withdrawn on-chain
              {withdrawnRecipient ? (
                <>
                  {' '}
                  to{' '}
                  <span className="font-mono text-xs">
                    {shortenAddress(withdrawnRecipient, 10, 8)}
                  </span>
                  {withdrawnToConnectedWallet
                    ? ' (your connected wallet).'
                    : ' — connect that wallet to view the confidential balance.'}
                </>
              ) : (
                '.'
              )}{' '}
              {displayWithdrawTxHash ? (
                <a
                  href={sepoliaTxUrl(displayWithdrawTxHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2"
                >
                  View transaction
                </a>
              ) : null}
            </p>
          ) : withdrawTxHash ? (
            <p className="withdraw-action-card__body text-[var(--color-success)]">
              Withdrawal submitted.{' '}
              <a
                href={sepoliaTxUrl(withdrawTxHash)}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2"
              >
                View transaction
              </a>
            </p>
          ) : (
            <>
              <p className="withdraw-action-card__body">
                Pull remaining confidential tokens back to your connected wallet. The contracting
                server signs the transaction with the claim admin key.
              </p>
              <div className="confidrop-actions mt-4">
                <Button
                  loading={withdrawing}
                  disabled={!canWithdraw || withdrawing}
                  onClick={() => void onWithdraw()}
                >
                  Withdraw unclaimed tokens
                </Button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
