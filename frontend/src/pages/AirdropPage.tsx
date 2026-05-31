import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { HugeiconsIcon } from '@hugeicons/react';
import { Tap02Icon } from '@hugeicons/core-free-icons';
import type { Address } from 'viem';
import { useAccount, usePublicClient } from 'wagmi';
import toast from 'react-hot-toast';
import {
  encryptUint64,
  useCreateAndFundConfidentialAirdropAndGetAddress,
  useSignClaimAuthorization,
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
import { shortenAddress } from '@/lib/utils';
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
} from '@/lib/supabase/claimsRepository';
import { useFactoryOperatorStatus, useSetFactoryOperator, waitForReceipt } from '@/hooks/useFactoryOperator';
import type { BalanceGateSnapshot } from '@/hooks/useRevealedConfidentialBalance';
import { canFundWithBalance, FundBalanceGuide } from '@/components/wizard/FundBalanceGuide';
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
import { SEPOLIA_CTOKEN_FAUCET_URL } from '@/lib/externalLinks';
import {
  getIssueApiMinRecipients,
  getIssueJobStatus,
  isIssueApiConfigured,
  mapApiStatusToProgress,
  shouldSuggestBackendIssue,
  sleep,
  startIssueJob,
} from '@/lib/api/issueClaimsClient';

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
    <div className="mt-4 space-y-3 border border-[var(--color-border-light)] bg-[var(--color-surface)] p-4">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold">
          Issuing {Math.min(active + 1, total)} / {total}
        </span>
        <span className="text-[var(--color-text-secondary)]">{pct}%</span>
      </div>
      <div className="h-2 overflow-hidden bg-[var(--color-border-light)]">
        <div
          className="h-full bg-[var(--color-primary)] transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">
        {recipients.map((row, i) => {
          const status = progress.statuses[i] ?? 'pending';
          const isActive = i === active && status !== 'done' && status !== 'error';
          return (
            <li
              key={row.address}
              className={`flex items-center justify-between gap-2 border border-transparent px-2 py-1.5 ${
                isActive ? 'border-[var(--color-primary)] bg-[var(--color-bg-white)]' : ''
              }`}
            >
              <span className="truncate font-mono">{shortenAddress(row.address, 8, 6)}</span>
              <span
                className={
                  status === 'done'
                    ? 'text-[var(--color-success)]'
                    : status === 'error'
                      ? 'text-[var(--color-error)]'
                      : 'text-[var(--color-text-secondary)]'
                }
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

export function AirdropPage() {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const queryClient = useQueryClient();
  const zamaSDK = useOptionalZamaSDK();
  const { selected } = useSelectedPair();

  const token = selected?.confidential;
  const tokenLabel = selected ? shieldedLabel(selected) : 'confidential token';
  const factory = TOKENOPS_CONTRACTS.sepolia.confidentialAirdropFactory;
  const dec = CONFIDENTIAL_DECIMALS;

  const [step, setStep] = useState<StepId>('operator');
  const [fundAmount, setFundAmount] = useState('10');
  const [daysOpen, setDaysOpen] = useState('30');
  const [userSalt] = useState(() => randomUserSalt());
  const [airdropAddress, setAirdropAddress] = useState<Address | null>(null);
  const [csv, setCsv] = useState('');
  const [recipients, setRecipients] = useState<RecipientRow[]>([]);
  const [issued, setIssued] = useState<IssuedClaim[]>([]);
  const [issuing, setIssuing] = useState(false);
  const [issueProgress, setIssueProgress] = useState<IssueProgressState | null>(null);
  const [useBackendIssue, setUseBackendIssue] = useState(false);
  const [manifestHostUrl, setManifestHostUrl] = useState('');
  const [supabasePublished, setSupabasePublished] = useState(false);
  const [publishingSupabase, setPublishingSupabase] = useState(false);
  const [balanceGate, setBalanceGate] = useState<BalanceGateSnapshot>({
    revealed: false,
    balance: undefined,
    isBusy: false,
  });

  const publishToSupabase = useCallback(
    async (claims: IssuedClaim[], quiet = false) => {
      if (!airdropAddress || !isSupabasePublishConfigured() || !claims.length) return false;
      setPublishingSupabase(true);
      try {
        const count = await publishCampaignClaims({
          airdropAddress,
          tokenSymbol: selected?.symbol,
          adminAddress: address,
          claims: claims.map((c) => ({
            recipient: c.recipient,
            encryptedInput: c.encryptedInput,
            signature: c.signature,
          })),
        });
        setSupabasePublished(true);
        if (!quiet) {
          toast.success(`${count} encrypted claim(s) published`, { id: 'supabase' });
        }
        return true;
      } catch (e) {
        toast.error(humanizeError(e, 'Could not publish claims'), { id: 'supabase' });
        return false;
      } finally {
        setPublishingSupabase(false);
      }
    },
    [airdropAddress, selected?.symbol, address],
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
  const signClaim = useSignClaimAuthorization();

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
    if (operatorDone && step === 'operator') setStep('campaign');
  }, [operatorDone, step]);

  useEffect(() => {
    setAirdropAddress(null);
    setIssued([]);
    setRecipients([]);
    setCsv('');
    setStep('operator');
  }, [token]);

  useEffect(() => {
    if (shouldSuggestBackendIssue(recipients.length)) {
      setUseBackendIssue(true);
    }
  }, [recipients.length]);

  const parsedFund = parseTokenAmount(fundAmount, dec);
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
    const now = Math.floor(Date.now() / 1000);
    const end = now + Number(daysOpen || 30) * 86400;
    try {
      toast.loading('Creating & funding airdrop…', { id: 'campaign' });
      const { airdrop } = await createCampaign.mutateAsync({
        params: {
          token,
          startTimestamp: now + 60,
          endTimestamp: end,
          canExtendClaimWindow: true,
          admin: address,
        },
        userSalt,
        amount: parsedFund,
      });
      setAirdropAddress(airdrop);
      queryClient.invalidateQueries({ queryKey: ['tokenops-sdk', 'fhe-airdrop'] });
      toast.success(`Campaign deployed at ${shortenAddress(airdrop)}`, { id: 'campaign' });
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
    async (next: IssuedClaim[], options?: { serverPublished?: boolean }) => {
      setIssued(next);
      if (!airdropAddress) return;
      saveClaimBundle(airdropAddress, next);
      saveCampaignManifest(buildCampaignManifest(airdropAddress, next, selected?.symbol));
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

  const onIssueClaimsInBrowser = useCallback(async () => {
    if (!airdropAddress || !zamaSDK?.relayer) return;
    setIssuing(true);
    const next: IssuedClaim[] = [];
    const statuses: IssueStepStatus[] = recipients.map(() => 'pending');
    setIssueProgress({ currentIndex: 0, statuses: [...statuses] });
    try {
      for (let i = 0; i < recipients.length; i++) {
        const row = recipients[i]!;
        statuses[i] = 'encrypting';
        setIssueProgress({ currentIndex: i, statuses: [...statuses] });
        const encrypted = await encryptUint64({
          encryptor: zamaSDK.relayer,
          contractAddress: airdropAddress,
          userAddress: row.address,
          value: row.amount,
        });
        statuses[i] = 'signing';
        setIssueProgress({ currentIndex: i, statuses: [...statuses] });
        const signature = await signClaim.mutateAsync({
          airdropAddress,
          recipient: row.address,
          encryptedAmountHandle: encrypted.handle,
        });
        statuses[i] = 'done';
        setIssueProgress({ currentIndex: i, statuses: [...statuses] });
        next.push({
          recipient: row.address,
          amount: row.amountLabel,
          encryptedInput: encrypted,
          signature,
        });
      }
      await finalizeIssuedClaims(next);
    } catch (e) {
      const failedIndex = statuses.findIndex((s) => s !== 'done');
      if (failedIndex >= 0) {
        statuses[failedIndex] = 'error';
        setIssueProgress({ currentIndex: failedIndex, statuses: [...statuses] });
      }
      toast.error(humanizeError(e), { id: 'issue' });
    } finally {
      setIssuing(false);
      if (statuses.every((s) => s === 'done')) {
        setIssueProgress(null);
      }
    }
  }, [airdropAddress, recipients, signClaim, zamaSDK?.relayer, finalizeIssuedClaims]);

  const onIssueClaimsViaBackend = useCallback(async () => {
    if (!airdropAddress) return;
    setIssuing(true);
    const statuses: IssueStepStatus[] = recipients.map(() => 'pending');
    setIssueProgress({ currentIndex: 0, statuses: [...statuses] });
    try {
      const { jobId } = await startIssueJob({
        airdropAddress,
        tokenSymbol: selected?.symbol,
        adminAddress: address,
        recipients: recipients.map((r) => ({
          address: r.address,
          amount: r.amount.toString(),
          amountLabel: r.amountLabel,
        })),
      });

      for (;;) {
        const status = await getIssueJobStatus(jobId);
        const mapped = mapApiStatusToProgress(status);
        setIssueProgress(mapped);

        if (status.status === 'done') {
          const next = status.issued ?? [];
          await finalizeIssuedClaims(next, { serverPublished: true });
          break;
        }
        if (status.status === 'error') {
          throw new Error(status.error ?? 'Issue job failed');
        }
        await sleep(1000);
      }
    } catch (e) {
      toast.error(humanizeError(e), { id: 'issue' });
    } finally {
      setIssuing(false);
    }
  }, [airdropAddress, recipients, selected?.symbol, address, finalizeIssuedClaims]);

  const issueApiConfigured = isIssueApiConfigured();
  const issueApiMinRecipients = getIssueApiMinRecipients();
  const canUseBackendIssue =
    issueApiConfigured && useBackendIssue && recipients.length >= issueApiMinRecipients;

  const onIssueClaims = useCallback(async () => {
    if (canUseBackendIssue) {
      await onIssueClaimsViaBackend();
    } else {
      await onIssueClaimsInBrowser();
    }
  }, [canUseBackendIssue, onIssueClaimsViaBackend, onIssueClaimsInBrowser]);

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
      <h1 className="text-3xl font-semibold">Confidential airdrop</h1>
      <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
        Launch an EIP-712 gated airdrop with encrypted allocations on any Sepolia confidential token.
      </p>

      <TokenPairToolbar
        description="Pick the ERC-7984 token to fund and distribute. Decrypt your balance before funding or issuing."
        balanceHint="Required before Create & fund or Issue — confirms you have enough confidential tokens."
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
              <Button
                className="mt-5"
                loading={settingOperator}
                disabled={operatorDone || !token}
                onClick={() => void onSetOperator()}
              >
                {operatorDone ? 'Factory operator approved' : 'Set factory as operator'}
              </Button>
              {operatorDone ? (
                <Button className="mt-3" variant="secondary" onClick={() => setStep('campaign')}>
                  Continue to campaign →
                </Button>
              ) : null}
            </WizardSection>
          )}

          {step === 'campaign' && (
            <WizardSection
              title="Step 2 — Create & fund campaign"
              description="Deploy a ConfidentialAirdrop clone and fund it with encrypted tokens in one transaction."
            >
              <ZamaGate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Fund amount"
                    inputMode="decimal"
                    value={fundAmount}
                    onChange={(e) => setFundAmount(e.target.value)}
                    hint={`Raw units use ${dec} decimals`}
                  />
                  <Input
                    label="Claim window (days)"
                    inputMode="numeric"
                    value={daysOpen}
                    onChange={(e) => setDaysOpen(e.target.value)}
                  />
                </div>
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
                <Button
                  className="mt-5"
                  loading={createCampaign.isPending}
                  disabled={!operatorDone || !parsedFund || !canCreateAndFund}
                  onClick={() => void onCreateCampaign()}
                >
                  Create & fund airdrop
                </Button>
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
              description="Encrypt each allocation for its recipient and publish signed authorizations to the claim registry. Recipients open the campaign link, connect their wallet, and claim."
            >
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
                    <div className="mt-4 border border-[var(--color-error)]/40 bg-[var(--color-error)]/5 px-4 py-3 text-sm">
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
                  {issueApiConfigured ? (
                    <label className="mt-4 flex cursor-pointer items-start gap-3 border border-[var(--color-border-light)] bg-[var(--color-surface)] p-3 text-sm">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={useBackendIssue}
                        onChange={(e) => setUseBackendIssue(e.target.checked)}
                        disabled={issuing}
                      />
                      <span>
                        <span className="font-semibold">Use backend issuing</span>
                        <span className="mt-1 block text-[var(--color-text-secondary)]">
                          {recipients.length >= issueApiMinRecipients
                            ? `Recommended for ${recipients.length} recipients — no MetaMask popups per row.`
                            : `Enable when you have ${issueApiMinRecipients}+ recipients (currently ${recipients.length}).`}
                        </span>
                      </span>
                    </label>
                  ) : null}
                  {canUseBackendIssue ? (
                    <>
                      <Button
                        className="mt-4"
                        loading={issuing}
                        disabled={!canIssueClaims || issuing}
                        onClick={() => void onIssueClaims()}
                      >
                        Issue all via backend
                      </Button>
                      {issueProgress ? (
                        <IssueProgressPanel recipients={recipients} progress={issueProgress} />
                      ) : null}
                      {issued.length > 0 && !issueProgress ? (
                        <p className="mt-3 text-sm text-[var(--color-success)]">
                          {issued.length} / {recipients.length} issued
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <ZamaGate>
                      <Button
                        className="mt-4"
                        loading={issuing}
                        disabled={!canIssueClaims || issuing || !zamaSDK?.relayer}
                        onClick={() => void onIssueClaims()}
                      >
                        Issue all claim authorizations
                      </Button>
                      {issueProgress ? (
                        <IssueProgressPanel recipients={recipients} progress={issueProgress} />
                      ) : null}
                      {issued.length > 0 && !issueProgress ? (
                        <p className="mt-3 text-sm text-[var(--color-success)]">
                          {issued.length} / {recipients.length} issued
                        </p>
                      ) : null}
                    </ZamaGate>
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

                  {isSupabasePublishConfigured() ? (
                    <Button
                      className="mt-4"
                      variant="secondary"
                      loading={publishingSupabase}
                      onClick={() => void publishToSupabase(issued)}
                    >
                      Republish claims
                    </Button>
                  ) : null}

                  {!isSupabasePublishConfigured() ? (
                    <>
                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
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
                        className="mt-4"
                        label="Manifest URL (after hosting)"
                        placeholder="https://gist.githubusercontent.com/…/campaign.json"
                        value={manifestHostUrl}
                        onChange={(e) => setManifestHostUrl(e.target.value)}
                        hint="Paste the public URL, then copy the campaign link again so it includes ?manifest="
                      />
                      <Button
                        className="mt-2"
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
                    </>
                  ) : (
                    <Button className="mt-4" variant="secondary" onClick={() => exportJson()}>
                      Download admin backup JSON (local only, includes cleartext amounts)
                    </Button>
                  )}

                  <details className="mt-6 text-sm">
                    <summary className="cursor-pointer font-semibold text-[var(--color-text-secondary)]">
                      Per-recipient links (optional, small drops only)
                    </summary>
                    <ul className="mt-3 max-h-48 space-y-2 overflow-y-auto">
                      {issued.map((c) => (
                        <li
                          key={c.recipient}
                          className="flex flex-wrap items-center justify-between gap-2 border border-[var(--color-border-light)] px-3 py-2"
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

      <a
        href={SEPOLIA_CTOKEN_FAUCET_URL}
        target="_blank"
        rel="noreferrer"
        className="mt-10 flex items-center gap-3 border border-[var(--color-border-light)] bg-[var(--color-surface)] px-4 py-4 text-sm text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-text-primary)]"
      >
        <HugeiconsIcon
          icon={Tap02Icon}
          size={28}
          className="shrink-0 text-[var(--color-primary)]"
        />
        <span>
          <span className="block font-semibold text-[var(--color-text-primary)]">
            Sepolia cToken faucet
          </span>
          <span className="mt-0.5 block text-xs">
            Get test confidential tokens, then shield before funding your campaign.
          </span>
        </span>
      </a>
    </div>
  );
}
