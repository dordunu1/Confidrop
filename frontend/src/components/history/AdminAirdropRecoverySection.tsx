import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Address, Hex } from 'viem';
import toast from 'react-hot-toast';
import type { AdminAirdropCampaign } from '@/lib/supabase/adminRepository';
import { fetchAdminAirdropClaimProgress } from '@/lib/supabase/adminRepository';
import { sepoliaTxUrl } from '@/lib/activityFormat';
import {
  fetchAirdropRecoveryStatus,
  isIssueApiConfigured,
  withdrawAirdropRemaining,
  type AirdropRecoveryStatus,
} from '@/lib/api/airdropWithdrawClient';
import { humanizeError } from '@/lib/humanizeError';
import { shortenAddress } from '@/lib/utils';
import { Button } from '@/components/ui/Button';

function formatWindowEnd(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function campaignOptionLabel(campaign: AdminAirdropCampaign): string {
  const token = campaign.tokenSymbol ?? 'Token';
  return `${token} · ${shortenAddress(campaign.airdropAddress, 6, 4)}`;
}

type PanelProps = {
  campaign: AdminAirdropCampaign;
  operatorAddress: Address;
};

function AirdropRecoveryPanel({ campaign, operatorAddress }: PanelProps) {
  const [status, setStatus] = useState<AirdropRecoveryStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawTxHash, setWithdrawTxHash] = useState<Hex | null>(null);
  const [claimProgress, setClaimProgress] = useState<{
    recipientCount: number;
    claimedCount: number;
  } | null>(null);

  const apiConfigured = isIssueApiConfigured();

  const loadStatus = useCallback(async () => {
    if (!apiConfigured) {
      setLoadingStatus(false);
      return;
    }
    setLoadingStatus(true);
    setStatusError(null);
    setWithdrawTxHash(null);
    try {
      const [nextStatus, progress] = await Promise.all([
        fetchAirdropRecoveryStatus(campaign.airdropAddress),
        fetchAdminAirdropClaimProgress(operatorAddress, campaign.airdropAddress),
      ]);
      setStatus(nextStatus);
      setClaimProgress(progress);
    } catch (e) {
      setStatusError(humanizeError(e));
    } finally {
      setLoadingStatus(false);
    }
  }, [apiConfigured, campaign.airdropAddress, operatorAddress]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const onWithdraw = async () => {
    setWithdrawing(true);
    try {
      toast.loading('Recovering unclaimed tokens…', { id: 'airdrop-withdraw' });
      const result = await withdrawAirdropRemaining({
        airdropAddress: campaign.airdropAddress,
        recipientAddress: operatorAddress,
      });
      setWithdrawTxHash(result.txHash);
      toast.success('Unclaimed tokens sent to your wallet', { id: 'airdrop-withdraw' });
      void loadStatus();
    } catch (e) {
      toast.error(humanizeError(e), { id: 'airdrop-withdraw' });
    } finally {
      setWithdrawing(false);
    }
  };

  const canRecover = Boolean(status?.hasClaimEnded && !withdrawTxHash);

  return (
    <div className="admin-recovery-panel">
      <dl className="admin-recovery-panel__facts">
        <div>
          <dt>Campaign</dt>
          <dd className="font-mono text-xs">{shortenAddress(campaign.airdropAddress, 10, 8)}</dd>
        </div>
        {claimProgress ? (
          <div>
            <dt>Recipients claimed</dt>
            <dd className="tabular-nums">
              {claimProgress.claimedCount} / {claimProgress.recipientCount}
            </dd>
          </div>
        ) : null}
        {status ? (
          <div>
            <dt>Claim window</dt>
            <dd>{formatWindowEnd(status.endTime)}</dd>
          </div>
        ) : null}
      </dl>

      {!apiConfigured ? (
        <p className="admin-recovery-panel__message admin-recovery-panel__message--error">
          Set <span className="font-mono text-xs">VITE_ISSUE_API_URL</span> to enable recovery.
        </p>
      ) : loadingStatus ? (
        <p className="admin-recovery-panel__message">Checking claim window…</p>
      ) : statusError ? (
        <p className="admin-recovery-panel__message admin-recovery-panel__message--error">
          {statusError}
        </p>
      ) : status && !status.hasClaimEnded ? (
        <p className="admin-recovery-panel__message">
          Claim window still open. Recovery is available after it closes.
        </p>
      ) : withdrawTxHash ? (
        <p className="admin-recovery-panel__message admin-recovery-panel__message--success">
          Recovery submitted.{' '}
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
          <p className="admin-recovery-panel__message">
            Remaining confidential tokens can be pulled back to your connected wallet.
          </p>
          <div className="confidrop-actions">
            <Button
              loading={withdrawing}
              disabled={!canRecover || withdrawing}
              onClick={() => void onWithdraw()}
            >
              Recover unclaimed tokens
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

type SectionProps = {
  campaigns: AdminAirdropCampaign[];
  operatorAddress?: Address;
};

export function AdminAirdropRecoverySection({ campaigns, operatorAddress }: SectionProps) {
  const [selectedAddress, setSelectedAddress] = useState('');

  const selectedCampaign = useMemo(
    () => campaigns.find((c) => c.airdropAddress === selectedAddress),
    [campaigns, selectedAddress],
  );

  useEffect(() => {
    if (campaigns.length === 0) {
      setSelectedAddress('');
      return;
    }
    if (!selectedAddress || !campaigns.some((c) => c.airdropAddress === selectedAddress)) {
      setSelectedAddress(campaigns[0]!.airdropAddress);
    }
  }, [campaigns, selectedAddress]);

  if (!operatorAddress) return null;

  return (
    <section className="admin-recovery-section">
      <hr className="admin-recovery-section__rule" />

      <div className="admin-recovery-section__toolbar">
        <div className="admin-recovery-section__intro">
          <h2 className="text-base font-semibold">Recover unclaimed airdrop funds</h2>
          <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
            After a claim window closes, pull remaining tokens to your wallet.
          </p>
        </div>

        {campaigns.length > 0 ? (
          <label className="admin-recovery-section__select-wrap">
            <span className="sr-only">Select airdrop campaign</span>
            <select
              className="admin-recovery-section__select"
              value={selectedAddress}
              onChange={(e) => setSelectedAddress(e.target.value)}
            >
              {campaigns.map((campaign) => (
                <option key={campaign.airdropAddress} value={campaign.airdropAddress}>
                  {campaignOptionLabel(campaign)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {campaigns.length === 0 ? (
        <p className="admin-recovery-section__empty">
          No airdrop campaigns from this wallet yet.
        </p>
      ) : selectedCampaign ? (
        <AirdropRecoveryPanel campaign={selectedCampaign} operatorAddress={operatorAddress} />
      ) : null}
    </section>
  );
}
