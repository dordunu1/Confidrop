import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Address } from 'viem';
import { getAddress } from 'viem';
import { useAccount, usePublicClient } from 'wagmi';
import toast from 'react-hot-toast';
import {
  useCreateAndFundConfidentialAirdropAndGetAddress,
} from '@tokenops/sdk/fhe-airdrop/react';
import { FLOW_PAGE_CLASS } from '@/lib/pageLayout';
import { TOKENOPS_CONTRACTS, CONFIDENTIAL_DECIMALS } from '@/lib/contracts';
import { formatBalanceDisplay, parseTokenAmount } from '@/lib/formatBalance';
import { humanizeError } from '@/lib/humanizeError';
import { shieldedLabel } from '@/lib/tokenLabels';
import type { IssuedClaim } from '@/lib/claimPayload';
import {
  randomUserSalt,
  totalRecipientAmount,
  type RecipientRow,
} from '@/lib/recipients';
import { shortenAddress, cn } from '@/lib/utils';
import { saveClaimBundle } from '@/lib/claimStorage';
import { buildClaimLink } from '@/lib/claimLinks';
import {
  buildCampaignClaimUrl,
  buildCampaignManifest,
  downloadCampaignManifest,
  saveCampaignManifest,
  saveManifestUrl,
  getManifestUrl,
} from '@/lib/claimManifest';
import {
  isSupabasePublishConfigured,
  publishCampaignClaims,
  recordCampaignFund,
} from '@/lib/supabase/claimsRepository';
import { useFactoryOperatorStatus, useSetFactoryOperator, waitForReceipt } from '@/hooks/useFactoryOperator';
import type { BalanceGateSnapshot } from '@/hooks/useRevealedConfidentialBalance';
import { canFundWithBalance, FundBalanceGuide } from '@/components/wizard/FundBalanceGuide';
import { ClaimWindowPanel } from '@/components/wizard/ClaimWindowPanel';
import { resolveClaimWindowTimestamps } from '@/lib/claimWindow';
import { useOptionalZamaSDK } from '@/providers/ZamaSdkProvider';
import { WalletGate } from '@/components/wizard/WalletGate';
import { SepoliaGate } from '@/components/wizard/SepoliaGate';
import { ZamaGate } from '@/components/wizard/ZamaGate';
import { WizardSection, WizardStepGrid, type WizardStepDef } from '@/components/wizard/WizardStepGrid';
import { Button } from '@/components/ui/Button';
import { DetailCardsPanel } from '@/components/ui/DetailCardsPanel';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { iconSlugForPair } from '@/lib/tokenIcons';
import { Input } from '@/components/ui/Input';
import { RecipientListEditor } from '@/components/recipients/RecipientListEditor';
import { TokenPairToolbar } from '@/components/tokens/TokenPairToolbar';
import { useSelectedPair } from '@/hooks/useSelectedPair';
import {
  isIssueApiConfigured,
  getIssueJobStatus,
  mapApiStatusToProgress,
  pollIssueJobUntilSettled,
  startIssueJob,
} from '@/lib/api/issueClaimsClient';
import {
  clearPersistedIssueJob,
  operatorMatchesPersistedJob,
  persistIssueJob,
  persistedRecipientsToRows,
  readAirdropWizardBoot,
  readPersistedIssueJob,
} from '@/lib/api/issueJobPersistence';
import {
  getAirdropClaimAdminAddress,
  isSplitClaimAdmin,
} from '@/lib/airdropClaimAdmin';

const STEPS: WizardStepDef[] = [
  { id: 'operator', title: 'Set operator', subtitle: 'Approve factory' },
  { id: 'campaign', title: 'Create campaign', subtitle: 'Fund airdrop clone' },
  { id: 'recipients', title: 'Recipients', subtitle: 'Addresses & amounts' },
  { id: 'issue', title: 'Issue claims', subtitle: 'Encrypt & sign' },
  { id: 'share', title: 'Share', subtitle: 'Campaign claim link' },
];

type StepId = (typeof STEPS)[number]['id'];

type IssueStepStatus = 'pending' | 'encrypting' | 'signing' | 'done' | 'error';

type IssueProgressState = {
  currentIndex: number;
  statuses: IssueStepStatus[];
};

function issueStatusLabel(status: IssueStepStatus): string {
  switch (status) {
    case 'pending':
      return 'Waiting';
    case 'encrypting':
      return 'Encrypting…';
    case 'signing':
      return 'Signing…';
    case 'done':
      return 'Done';
    case 'error':
      return 'Failed';
  }
}

function IssueProgressPanel({
  recipients,
  progress,
}: {
  recipients: RecipientRow[];
  progress: IssueProgressState;
}) {
  const doneCount = progress.statuses.filter((s) => s === 'done').length;
  const total = recipients.length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
  const active = progress.currentIndex;

  return (
    <div className="confidrop-issue-progress confidrop-issue-progress--panel mt-4">
      <div className="confidrop-issue-progress__header">
        <span className="confidrop-issue-progress__title">
          Issuing {Math.min(active + 1, total)} / {total}
        </span>
        <span className="confidrop-issue-progress__pct">{pct}%</span>
      </div>
      <div className="confidrop-issue-progress__track">
        <div className="confidrop-issue-progress__fill" style={{ width: `${pct}%` }} />
      </div>
      <ul className="confidrop-issue-progress__list">
        {recipients.map((row, i) => {
          const status = progress.statuses[i] ?? 'pending';
          const isActive = i === active && status !== 'done' && status !== 'error';
          return (
            <li
              key={row.address}
              className={cn(
                'confidrop-issue-progress__row',
                isActive && 'confidrop-issue-progress__row--active',
              )}
            >
              <span className="truncate font-mono text-[var(--color-text-primary)]">
                {shortenAddress(row.address, 8, 6)}
              </span>
              <span
                className={cn(
                  'confidrop-issue-progress__status',
                  status === 'done' && 'confidrop-issue-progress__status--done',
                  status === 'error' && 'confidrop-issue-progress__status--error',
                  isActive && 'confidrop-issue-progress__status--active',
                )}
              >
                {issueStatusLabel(status)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function loadAirdropWizardBoot() {
  return readAirdropWizardBoot();
}

export function AirdropPage() {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const queryClient = useQueryClient();
  const zamaSDK = useOptionalZamaSDK();
  const { pairs, selected, selectPair } = useSelectedPair();
  const [wizardBoot] = useState(loadAirdropWizardBoot);

  const token = selected?.confidential;
  const tokenLabel = selected ? shieldedLabel(selected) : 'confidential token';
  const factory = TOKENOPS_CONTRACTS.sepolia.confidentialAirdropFactory;
  const dec = CONFIDENTIAL_DECIMALS;

  const [step, setStep] = useState<StepId>(wizardBoot.step);
  const [fundAmount, setFundAmount] = useState('10');
  const [claimOpenDate, setClaimOpenDate] = useState('');
  const [claimCloseDate, setClaimCloseDate] = useState('');
  const [userSalt] = useState(() => randomUserSalt());
  const [airdropAddress, setAirdropAddress] = useState<Address | null>(wizardBoot.airdropAddress);
  const [csv, setCsv] = useState('');
  const [recipients, setRecipients] = useState<RecipientRow[]>(wizardBoot.recipients);
  const [issued, setIssued] = useState<IssuedClaim[]>([]);
  const [issuing, setIssuing] = useState(Boolean(wizardBoot.resumeJobId));
  const [issueProgress, setIssueProgress] = useState<IssueProgressState | null>(null);
  const [manifestHostUrl, setManifestHostUrl] = useState('');
  const [supabasePublished, setSupabasePublished] = useState(false);
  const [publishingSupabase, setPublishingSupabase] = useState(false);
  const [balanceGate, setBalanceGate] = useState<BalanceGateSnapshot>({
    revealed: false,
    balance: undefined,
    isBusy: false,
  });
  const resumeIssueJobRef = useRef(false);
  const pendingResumeJobIdRef = useRef<string | null>(wizardBoot.resumeJobId);
  const prevTokenRef = useRef<string | null | undefined>(undefined);

  const parsedFund = parseTokenAmount(fundAmount, dec);

  const claimAdminAddress = useMemo(
    () => (address ? getAirdropClaimAdminAddress(address) : null),
    [address],
  );
  const splitClaimAdmin = isSplitClaimAdmin(address);

  const publishToSupabase = useCallback(
    async (claims: IssuedClaim[], quiet = false) => {
      if (!airdropAddress || !isSupabasePublishConfigured() || !claims.length) return false;
      setPublishingSupabase(true);
      try {
        const count = await publishCampaignClaims({
          airdropAddress,
          tokenSymbol: selected?.symbol,
          adminAddress: address,
          fundAmount: parsedFund ?? undefined,
          claims: claims.map((c) => ({
            recipient: c.recipient,
            encryptedInput: c.encryptedInput,
            signature: c.signature,
          })),
        });
        setSupabasePublished(true);
        if (!quiet) {
          toast.success(`${count} encrypted claim(s) posted`, { id: 'supabase' });
        }
        return true;
      } catch (e) {
        toast.error(humanizeError(e, 'Could not publish claims'), { id: 'supabase' });
        return false;
      } finally {
        setPublishingSupabase(false);
      }
    },
    [airdropAddress, selected?.symbol, address, parsedFund],
  );

  const { data: isOperator, refetch: refetchOperator } = useFactoryOperatorStatus(
    token,
    address,
    factory,
  );
  const { setFactoryOperator, isPending: settingOperator } = useSetFactoryOperator(token);

  const createCampaign = useCreateAndFundConfidentialAirdropAndGetAddress({
    address: factory,
    encryptor: () => zamaSDK?.relayer,
  });

  const operatorDone = isOperator === true;
  const campaignDone = Boolean(airdropAddress);
  const recipientsDone = recipients.length > 0;
  const issueDone = issued.length > 0 && issued.length === recipients.length;

  const completed = useMemo(() => {
    const s = new Set<string>();
    if (operatorDone) s.add('operator');
    if (campaignDone) s.add('campaign');
    if (recipientsDone) s.add('recipients');
    if (issueDone) s.add('issue');
    if (issueDone) s.add('share');
    return s;
  }, [operatorDone, campaignDone, recipientsDone, issueDone]);

  useEffect(() => {
    if (pendingResumeJobIdRef.current) return;
    if (operatorDone && step === 'operator') setStep('campaign');
  }, [operatorDone, step]);

  useEffect(() => {
    const tokenKey = token ?? null;
    if (prevTokenRef.current === undefined) {
      prevTokenRef.current = tokenKey;
      return;
    }
    if (prevTokenRef.current === tokenKey) return;
    prevTokenRef.current = tokenKey;
    // Hydrating the token from a persisted issue job is not a user token change.
    if (pendingResumeJobIdRef.current) return;
    clearPersistedIssueJob();
    setAirdropAddress(null);
    setIssued([]);
    setRecipients([]);
    setCsv('');
    setStep('operator');
  }, [token]);

  useEffect(() => {
    if (!pendingResumeJobIdRef.current) return;
    const persisted = readPersistedIssueJob();
    if (!persisted?.tokenAddress || pairs.length === 0) return;
    const target = getAddress(persisted.tokenAddress);
    if (selected?.confidential && getAddress(selected.confidential) === target) return;
    const pair = pairs.find((p) => getAddress(p.confidential) === target);
    if (pair) {
      prevTokenRef.current = getAddress(pair.confidential);
      selectPair(pair);
    }
  }, [pairs, selected, selectPair]);

  useEffect(() => {
    if (!pendingResumeJobIdRef.current) return;
    if (step === 'issue' || step === 'share') return;
    setStep('issue');
  }, [step]);

  const totalAllocation = useMemo(
    () => (recipients.length > 0 ? totalRecipientAmount(recipients) : 0n),
    [recipients],
  );
  const canCreateAndFund = canFundWithBalance(balanceGate, parsedFund);
  const campaignFundCoversTotal =
    parsedFund != null && parsedFund > 0n && totalAllocation > 0n && parsedFund >= totalAllocation;
  const canIssueClaims =
    balanceGate.revealed &&
    totalAllocation > 0n &&
    recipients.length > 0 &&
    campaignFundCoversTotal;

  const stepsNeedingBalanceReveal =
    step === 'campaign' || step === 'recipients' || step === 'issue';

  const onSetOperator = async () => {
    if (!token) {
      toast.error('Select a confidential token first');
      return;
    }
    try {
      toast.loading('Confirm setOperator in wallet…', { id: 'operator' });
      const hash = await setFactoryOperator(factory);
      if (publicClient) await waitForReceipt(publicClient, hash);
      await refetchOperator();
      toast.success('Factory approved as ERC-7984 operator', { id: 'operator' });
    } catch (e) {
      toast.error(humanizeError(e), { id: 'operator' });
    }
  };

  const onCreateCampaign = async () => {
    if (!address || !parsedFund || !zamaSDK?.relayer || !token) return;
    const claimAdmin = getAirdropClaimAdminAddress(address);
    const now = Math.floor(Date.now() / 1000);
    const { startTimestamp, endTimestamp } = resolveClaimWindowTimestamps(
      claimOpenDate,
      claimCloseDate,
      now,
    );
    try {
      toast.loading('Creating & funding airdrop…', { id: 'campaign' });
      const { airdrop } = await createCampaign.mutateAsync({
        params: {
          token,
          startTimestamp,
          endTimestamp,
          canExtendClaimWindow: true,
          admin: claimAdmin,
        },
        userSalt,
        amount: parsedFund,
      });
      setAirdropAddress(airdrop);
      queryClient.invalidateQueries({ queryKey: ['tokenops-sdk', 'fhe-airdrop'] });
      toast.success(`Campaign deployed at ${shortenAddress(airdrop)}`, { id: 'campaign' });
      if (isSupabasePublishConfigured() && address) {
        void recordCampaignFund({
          airdropAddress: airdrop,
          fundAmount: parsedFund,
          tokenSymbol: selected?.symbol,
          adminAddress: address,
        }).catch(() => {
          /* history indexing is best-effort at fund time */
        });
      }
      setStep('recipients');
    } catch (e) {
      toast.error(humanizeError(e), { id: 'campaign' });
    }
  };

  const onRecipientsLoaded = (rows: RecipientRow[]) => {
    setRecipients(rows);
    setStep('issue');
  };

  const finalizeIssuedClaims = useCallback(
    async (
      next: IssuedClaim[],
      options?: { serverPublished?: boolean; campaignAddress?: Address },
    ) => {
      const campaign = options?.campaignAddress ?? airdropAddress;
      if (!campaign) return;
      setIssued(next);
      setAirdropAddress(campaign);
      saveClaimBundle(campaign, next);
      saveCampaignManifest(buildCampaignManifest(campaign, next, selected?.symbol));
      if (options?.serverPublished) {
        setSupabasePublished(true);
      } else {
        await publishToSupabase(next, true);
      }
      toast.success(`${next.length} claim authorizations issued`, { id: 'issue' });
      setStep('share');
    },
    [airdropAddress, publishToSupabase, selected?.symbol],
  );

  const runIssueJobPolling = useCallback(
    async (jobId: string, campaign: Address) => {
      const status = await pollIssueJobUntilSettled(jobId, (jobStatus) => {
        setIssueProgress(mapApiStatusToProgress(jobStatus));
      });

      if (status.status === 'done') {
        clearPersistedIssueJob();
        const next = status.issued ?? [];
        await finalizeIssuedClaims(next, { serverPublished: true, campaignAddress: campaign });
        return;
      }

      clearPersistedIssueJob();
      throw new Error(status.error ?? 'Issue job failed');
    },
    [finalizeIssuedClaims],
  );

  const onIssueClaimsViaBackend = useCallback(async () => {
    if (!airdropAddress) return;
    setIssuing(true);
    const statuses: IssueStepStatus[] = recipients.map(() => 'pending');
    setIssueProgress({ currentIndex: 0, statuses: [...statuses] });
    try {
      const { jobId } = await startIssueJob({
        airdropAddress,
        tokenSymbol: selected?.symbol,
        operatorAddress: address,
        recipients: recipients.map((r) => ({
          address: r.address,
          amount: r.amount.toString(),
          amountLabel: r.amountLabel,
        })),
      });

      persistIssueJob({
        jobId,
        airdropAddress,
        operatorAddress: address,
        tokenAddress: token,
        tokenSymbol: selected?.symbol,
        recipients: recipients.map((r) => ({
          address: r.address,
          amount: r.amount.toString(),
          amountLabel: r.amountLabel,
        })),
      });

      await runIssueJobPolling(jobId, airdropAddress);
      pendingResumeJobIdRef.current = null;
    } catch (e) {
      toast.error(humanizeError(e), { id: 'issue' });
    } finally {
      setIssuing(false);
      if (!readPersistedIssueJob()) {
        setIssueProgress(null);
      }
    }
  }, [airdropAddress, recipients, selected?.symbol, address, token, runIssueJobPolling]);

  const issueApiConfigured = isIssueApiConfigured();

  useEffect(() => {
    const jobId = pendingResumeJobIdRef.current;
    if (!jobId || !issueApiConfigured || resumeIssueJobRef.current) return;

    const persisted = readPersistedIssueJob();
    if (!persisted || !operatorMatchesPersistedJob(address, persisted)) return;

    resumeIssueJobRef.current = true;
    const campaign = getAddress(persisted.airdropAddress);
    const rows = persistedRecipientsToRows(persisted.recipients);

    setAirdropAddress(campaign);
    setRecipients(rows);
    setStep('issue');
    setIssuing(true);

    void (async () => {
      try {
        const initial = await getIssueJobStatus(jobId);
        setIssueProgress(mapApiStatusToProgress(initial));

        if (initial.status === 'done') {
          clearPersistedIssueJob();
          pendingResumeJobIdRef.current = null;
          await finalizeIssuedClaims(initial.issued ?? [], {
            serverPublished: true,
            campaignAddress: campaign,
          });
          return;
        }
        if (initial.status === 'error') {
          throw new Error(initial.error ?? 'Issue job failed');
        }

        toast.loading('Resuming claim issuance…', { id: 'issue' });
        await runIssueJobPolling(jobId, campaign);
        pendingResumeJobIdRef.current = null;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (message.includes('404') || message.toLowerCase().includes('not found')) {
          clearPersistedIssueJob();
          pendingResumeJobIdRef.current = null;
          toast.error(
            'Issue job expired on the server (e.g. after a redeploy). Start issuing again.',
            { id: 'issue' },
          );
        } else {
          toast.error(humanizeError(e), { id: 'issue' });
        }
      } finally {
        setIssuing(false);
        if (!readPersistedIssueJob()) {
          setIssueProgress(null);
        }
        resumeIssueJobRef.current = false;
      }
    })();
  }, [issueApiConfigured, address, finalizeIssuedClaims, runIssueJobPolling]);

  const onIssueClaims = useCallback(async () => {
    if (!issueApiConfigured) {
      toast.error(
        'Airdrop issuing requires the contracting server. Set VITE_ISSUE_API_URL in your environment.',
      );
      return;
    }
    await onIssueClaimsViaBackend();
  }, [issueApiConfigured, onIssueClaimsViaBackend]);

  const exportJson = () => {
    if (!airdropAddress) return;
    const payload = {
      airdropAddress,
      token: selected?.symbol ?? 'unknown',
      claims: issued,
    };
    saveClaimBundle(airdropAddress, issued);
    saveCampaignManifest(buildCampaignManifest(airdropAddress, issued, selected?.symbol));
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `confidrop-claims-${airdropAddress.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Claims saved — recipients on this browser can auto-load from /claim');
  };

  return (
    <div className={FLOW_PAGE_CLASS}>
      <section className="hero-gradient app-illustrated-hero app-illustrated-hero--airdrop">
        <div className="app-illustrated-hero__copy">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Campaign builder
          </p>
          <h1 className="mt-2 text-3xl font-semibold">Confidential airdrop</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Launch an EIP-712 gated airdrop with encrypted allocations on any Sepolia confidential token.
          </p>
        </div>
        <img
          className="app-illustrated-hero__image"
          src="/illustrations/confidrop-airdrop-token-gift.webp"
          alt=""
          aria-hidden="true"
        />
      </section>

      <TokenPairToolbar
        description="Pick the ERC-7984 token to fund and distribute. Decrypt your balance before funding or issuing."
        balanceHint={
          stepsNeedingBalanceReveal && !balanceGate.revealed
            ? 'Opening your wallet to decrypt balance…'
            : 'Required before Create & fund or Issue — confirms you have enough confidential tokens.'
        }
        autoReveal={stepsNeedingBalanceReveal && !issuing}
        onBalanceGateChange={setBalanceGate}
      />

      <WalletGate>
        <SepoliaGate>
          <WizardStepGrid
            steps={STEPS}
            currentId={step}
            completedIds={completed}
            onStepClick={(id) => setStep(id as StepId)}
          />

          {step === 'operator' && (
            <WizardSection
              title="Step 1 — Approve TokenOps factory"
              description="Before the factory can pull confidential tokens to fund your campaign, your wallet must call setOperator on the ERC-7984 token. This is a one-time approval per token."
            >
              <DetailCardsPanel
                items={[
                  {
                    id: 'token',
                    label: 'Token',
                    value: selected ? (
                      <span className="flex items-center gap-2">
                        <TokenAvatar
                          label={tokenLabel}
                          shielded
                          iconSlug={iconSlugForPair(selected)}
                          size="sm"
                        />
                        {tokenLabel}
                      </span>
                    ) : (
                      tokenLabel
                    ),
                  },
                  {
                    id: 'factory',
                    label: 'Factory',
                    value: factory,
                    mono: true,
                  },
                  {
                    id: 'status',
                    label: 'Operator status',
                    value:
                      isOperator === undefined
                        ? 'Checking…'
                        : operatorDone
                          ? 'Approved'
                          : 'Not set',
                  },
                ]}
              />
              <div className="confidrop-actions confidrop-actions--row">
                <Button
                  size="sm"
                  loading={settingOperator}
                  disabled={operatorDone || !token}
                  onClick={() => void onSetOperator()}
                >
                  {operatorDone ? 'Factory operator approved' : 'Set factory as operator'}
                </Button>
                {operatorDone ? (
                  <Button size="sm" variant="secondary" onClick={() => setStep('campaign')}>
                    Continue to campaign
                  </Button>
                ) : null}
              </div>
            </WizardSection>
          )}

          {step === 'campaign' && (
            <WizardSection
              title="Step 2 — Create & fund campaign"
              description="Deploy a ConfidentialAirdrop clone and fund it with encrypted tokens in one transaction."
            >
              <ZamaGate>
                <div className="grid gap-4">
                  <Input
                    label="Fund amount"
                    inputMode="decimal"
                    value={fundAmount}
                    onChange={(e) => setFundAmount(e.target.value)}
                    hint={`Raw units use ${dec} decimals`}
                  />
                  <ClaimWindowPanel
                    openDate={claimOpenDate}
                    closeDate={claimCloseDate}
                    onOpenChange={setClaimOpenDate}
                    onCloseChange={setClaimCloseDate}
                    disabled={createCampaign.isPending}
                  />
                </div>
                <p className="text-xs leading-relaxed text-[var(--color-text-tertiary)]">
                  Campaign salt (auto-generated for this session):{' '}
                  <span className="break-all font-mono text-[0.68rem] text-[var(--color-text-secondary)]">
                    {userSalt}
                  </span>
                </p>
                {airdropAddress ? (
                  <div className="mt-4">
                    <DetailCardsPanel
                      items={[
                        {
                          id: 'campaign',
                          label: 'Campaign address',
                          value: airdropAddress,
                          mono: true,
                        },
                      ]}
                    />
                  </div>
                ) : null}
                <FundBalanceGuide
                  className="mt-4"
                  gate={balanceGate}
                  requiredAmount={parsedFund}
                  pair={selected}
                  actionLabel="create and fund this campaign"
                />
                {splitClaimAdmin && claimAdminAddress && address ? (
                  <p className="mt-4 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                    Your wallet{' '}
                    <span className="font-mono text-xs">{shortenAddress(address, 6, 4)}</span> deploys
                    and funds. Claim authorizations are signed off-chain by{' '}
                    <span className="font-mono text-xs">{shortenAddress(claimAdminAddress, 6, 4)}</span>{' '}
                    (backend key). History still tracks campaigns under your connected wallet.
                  </p>
                ) : null}
                <div className="confidrop-actions">
                  <Button
                    loading={createCampaign.isPending}
                    disabled={!operatorDone || !parsedFund || !canCreateAndFund}
                    onClick={() => void onCreateCampaign()}
                  >
                    Create & fund airdrop
                  </Button>
                </div>
              </ZamaGate>
            </WizardSection>
          )}

          {step === 'recipients' && (
            <WizardSection
              title="Step 3 — Add recipients"
              description="Paste rows, or import a spreadsheet (.csv, .xls, .xlsx) with address and amount columns."
            >
              <RecipientListEditor
                value={csv}
                onChange={setCsv}
                decimals={dec}
                onConfirm={onRecipientsLoaded}
                confirmLabel="Load recipients"
                previewEyebrow="Recipients preview"
                readyFilterLabel="To issue"
                loadedCount={recipients.length}
                loadedSummary={
                  recipients.length > 0
                    ? `${recipients.length} recipients · total ${formatBalanceDisplay(totalRecipientAmount(recipients), dec)} ${tokenLabel}`
                    : undefined
                }
              />
              {totalAllocation > 0n ? (
                <FundBalanceGuide
                  className="mt-4"
                  gate={balanceGate}
                  requiredAmount={totalAllocation}
                  pair={selected}
                  actionLabel="fund and issue this airdrop"
                />
              ) : null}
            </WizardSection>
          )}

          {step === 'issue' && (
            <WizardSection
              title="Step 4 — Issue claim authorizations"
              description="The contracting server encrypts each allocation and signs EIP-712 authorizations with the claim admin key, then publishes to the registry."
            >
              {issuing ? (
                <p className="confidrop-callout mb-4 text-sm text-[var(--color-text-secondary)]">
                  Issuance in progress on the server. You can refresh this page — it will resume on
                  Step 4 and pick up where the job left off.
                </p>
              ) : null}
              {!airdropAddress ? (
                <p className="text-sm text-[var(--color-text-tertiary)]">Create a campaign first.</p>
              ) : (
                <>
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    Campaign{' '}
                    <span className="font-mono text-xs">{shortenAddress(airdropAddress, 8, 6)}</span>
                    · {recipients.length} recipients · total{' '}
                    {formatBalanceDisplay(totalAllocation, dec)} {tokenLabel}
                  </p>
                  <FundBalanceGuide
                    className="mt-4"
                    gate={balanceGate}
                    requiredAmount={totalAllocation}
                    pair={selected}
                    actionLabel="issue claim authorizations"
                    fundedExternally={campaignFundCoversTotal}
                    fundedExternallyMessage={
                      parsedFund && campaignFundCoversTotal
                        ? `Campaign funded with ${formatBalanceDisplay(parsedFund, dec)} ${tokenLabel} — covers ${formatBalanceDisplay(totalAllocation, dec)} for recipients.`
                        : undefined
                    }
                    proceedAllowed={campaignFundCoversTotal}
                  />
                  {campaignDone && !campaignFundCoversTotal && totalAllocation > 0n ? (
                    <div className="confidrop-callout confidrop-callout--error mt-4 text-sm">
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        Campaign was under-funded
                      </p>
                      <p className="mt-1 text-[var(--color-text-secondary)]">
                        You funded {formatBalanceDisplay(parsedFund ?? 0n, dec)} {tokenLabel} but
                        recipients total {formatBalanceDisplay(totalAllocation, dec)}. Create a new
                        campaign with a higher fund amount.
                      </p>
                    </div>
                  ) : null}
                  {!issueApiConfigured ? (
                    <p className="text-sm text-[var(--color-error)]">
                      Contracting server is not configured. Set{' '}
                      <span className="font-mono text-xs">VITE_ISSUE_API_URL</span> (and{' '}
                      <span className="font-mono text-xs">VITE_ISSUE_API_SECRET</span>) to issue
                      claims.
                    </p>
                  ) : (
                    <>
                      <p className="text-sm text-[var(--color-text-secondary)]">
                        Issuing always runs on the server — one encrypt + EIP-712 signature per
                        recipient, signed by the claim admin key (
                        {claimAdminAddress ? (
                          <span className="font-mono text-xs">
                            {shortenAddress(claimAdminAddress, 6, 4)}
                          </span>
                        ) : (
                          '…'
                        )}
                        ). Your connected wallet is not prompted per row.
                      </p>
                      <div className="confidrop-actions">
                        <Button
                          className="confidrop-backend-issue-btn"
                          loading={issuing}
                          disabled={!canIssueClaims || issuing}
                          onClick={() => void onIssueClaims()}
                        >
                          Issue all claim authorizations
                        </Button>
                      </div>
                      {issueProgress ? (
                        <IssueProgressPanel recipients={recipients} progress={issueProgress} />
                      ) : null}
                      {issued.length > 0 && !issueProgress ? (
                        <p className="text-sm text-[var(--color-success)]">
                          {issued.length} / {recipients.length} issued
                        </p>
                      ) : null}
                    </>
                  )}
                </>
              )}
            </WizardSection>
          )}

          {step === 'share' && (
            <WizardSection
              title="Step 5 — Share with recipients"
              description={
                isSupabasePublishConfigured()
                  ? 'Encrypted authorizations are published (no cleartext amounts). Share one campaign link — recipients connect wallet and claim.'
                  : 'Share one campaign link for everyone, or host a manifest file for offline lookup.'
              }
            >
              {issued.length === 0 ? (
                <p className="text-sm text-[var(--color-text-tertiary)]">Issue claims first.</p>
              ) : (
                <>
                  {isSupabasePublishConfigured() ? (
                    <p className="text-sm text-[var(--color-success)]">
                      {supabasePublished
                        ? 'Encrypted authorizations published (amounts not stored in cleartext)'
                        : 'Registry connected — click Republish if auto-publish did not run'}
                    </p>
                  ) : null}

                  <div className="hero-gradient space-y-3 px-4 py-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                      Campaign claim link (share this)
                    </p>
                    <p className="break-all font-mono text-xs text-[var(--color-text-primary)]">
                      {airdropAddress
                        ? buildCampaignClaimUrl(
                            airdropAddress,
                            isSupabasePublishConfigured()
                              ? undefined
                              : manifestHostUrl.trim() || getManifestUrl(airdropAddress) || undefined,
                          )
                        : '—'}
                    </p>
                    <div className="confidrop-actions">
                      <Button
                        size="sm"
                        onClick={() => {
                        if (!airdropAddress) return;
                        const url = buildCampaignClaimUrl(
                          airdropAddress,
                          isSupabasePublishConfigured()
                            ? undefined
                            : manifestHostUrl.trim() || getManifestUrl(airdropAddress) || undefined,
                        );
                        void navigator.clipboard.writeText(url);
                        toast.success('Campaign link copied — one URL for all recipients');
                      }}
                    >
                      Copy campaign link
                    </Button>
                    </div>
                  </div>

                  {isSupabasePublishConfigured() ? (
                    <div className="confidrop-actions">
                      <Button
                        variant="secondary"
                        loading={publishingSupabase}
                        onClick={() => void publishToSupabase(issued)}
                      >
                        Republish claims
                      </Button>
                      <Button variant="secondary" onClick={() => exportJson()}>
                        Download admin backup JSON (local only, includes cleartext amounts)
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="confidrop-actions confidrop-actions--row">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            if (!airdropAddress) return;
                            const manifest = buildCampaignManifest(
                              airdropAddress,
                              issued,
                              selected?.symbol,
                            );
                            saveCampaignManifest(manifest);
                            downloadCampaignManifest(manifest);
                            toast.success('Manifest downloaded — host this file publicly');
                          }}
                        >
                          Download campaign manifest
                        </Button>
                        <Button variant="secondary" onClick={() => exportJson()}>
                          Download full export JSON
                        </Button>
                      </div>

                      <Input
                        className="mt-4 w-full max-w-xl"
                        label="Manifest URL (after hosting)"
                        placeholder="https://gist.githubusercontent.com/…/campaign.json"
                        value={manifestHostUrl}
                        onChange={(e) => setManifestHostUrl(e.target.value)}
                        hint="Paste the public URL, then copy the campaign link again so it includes ?manifest="
                      />
                      <div className="confidrop-actions">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!airdropAddress || !manifestHostUrl.trim()}
                          onClick={() => {
                            if (!airdropAddress || !manifestHostUrl.trim()) return;
                            saveManifestUrl(airdropAddress, manifestHostUrl.trim());
                            toast.success('Manifest URL saved — campaign link now includes it');
                          }}
                        >
                          Save manifest URL
                        </Button>
                        <Button variant="secondary" onClick={() => exportJson()}>
                          Download admin backup JSON (local only, includes cleartext amounts)
                        </Button>
                      </div>
                    </>
                  )}

                  <details className="mt-6 text-sm">
                    <summary className="cursor-pointer font-semibold text-[var(--color-text-secondary)]">
                      Per-recipient links (optional, small drops only)
                    </summary>
                    <ul className="mt-3 max-h-48 space-y-2 overflow-y-auto">
                      {issued.map((c) => (
                        <li
                          key={c.recipient}
                          className="confidrop-panel-inset flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                        >
                          <span className="font-mono text-xs">{shortenAddress(c.recipient)}</span>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              if (!airdropAddress) return;
                              const link = buildClaimLink(airdropAddress, c);
                              void navigator.clipboard.writeText(link);
                              toast.success(`Direct link copied for ${shortenAddress(c.recipient)}`);
                            }}
                          >
                            Copy direct link
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </details>

                  <p className="mt-4 text-xs text-[var(--color-text-tertiary)]">
                    Recipients: open the <strong>campaign link</strong>, connect wallet — allocation
                    loads automatically. No JSON pasting for 100+ person drops.
                  </p>
                </>
              )}
            </WizardSection>
          )}
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
