import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAccount, useBalance, usePublicClient } from 'wagmi';
import type { Hex } from 'viem';
import toast from 'react-hot-toast';
import {
  useApproveTokenOnWallets,
  useDisperse,
  useHasApprovedSubwallets,
  useIsRegistered,
  usePreflightDisperse,
  useRegister,
} from '@tokenops/sdk/fhe-disperse/react';
import { FLOW_PAGE_CLASS } from '@/lib/pageLayout';
import { TOKENOPS_CONTRACTS, CONFIDENTIAL_DECIMALS } from '@/lib/contracts';
import { formatBalanceDisplay, formatDisperseEthFee } from '@/lib/formatBalance';
import { humanizeError } from '@/lib/humanizeError';
import { shieldedLabel } from '@/lib/tokenLabels';
import {
  totalRecipientAmount,
  type RecipientRow,
} from '@/lib/recipients';
import { useOptionalZamaSDK } from '@/providers/ZamaSdkProvider';
import { WalletGate } from '@/components/wizard/WalletGate';
import { SepoliaGate } from '@/components/wizard/SepoliaGate';
import { ZamaGate } from '@/components/wizard/ZamaGate';
import { WizardSection, WizardStepGrid, type WizardStepDef } from '@/components/wizard/WizardStepGrid';
import { Button } from '@/components/ui/Button';
import { DetailCardsPanel } from '@/components/ui/DetailCardsPanel';
import { StatusCheckPanel } from '@/components/ui/StatusCheckPanel';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { iconSlugForPair } from '@/lib/tokenIcons';
import { RecipientListEditor } from '@/components/recipients/RecipientListEditor';
import { TokenPairToolbar } from '@/components/tokens/TokenPairToolbar';
import { useSelectedPair } from '@/hooks/useSelectedPair';
import { invalidateDisperseQueries } from '@/hooks/useDisperseQuerySync';
import {
  useFactoryOperatorStatus,
  useSetFactoryOperator,
  waitForReceipt,
} from '@/hooks/useFactoryOperator';
import type { BalanceGateSnapshot } from '@/hooks/useRevealedConfidentialBalance';
import { canFundWithBalance, FundBalanceGuide } from '@/components/wizard/FundBalanceGuide';
import { isSupabaseConfigured, recordDisperseActivity } from '@/lib/supabase/disperseRepository';

const STEPS: WizardStepDef[] = [
  { id: 'register', title: 'Register', subtitle: 'Deploy wallet pair' },
  { id: 'approve', title: 'Approve wallets', subtitle: 'Token on subwallets' },
  { id: 'recipients', title: 'Recipients', subtitle: 'Bulk list' },
  { id: 'preflight', title: 'Preflight', subtitle: 'Readiness check' },
  { id: 'disperse', title: 'Disperse', subtitle: 'Encrypt & send' },
];

type StepId = (typeof STEPS)[number]['id'];

export function DispersePage() {
  const { address } = useAccount();
  const queryClient = useQueryClient();
  const publicClient = usePublicClient();
  const zamaSDK = useOptionalZamaSDK();
  const { selected } = useSelectedPair();

  const singleton = TOKENOPS_CONTRACTS.sepolia.disperseConfidential;
  const token = selected?.confidential;
  const tokenLabel = selected ? shieldedLabel(selected) : 'confidential token';
  const dec = CONFIDENTIAL_DECIMALS;

  const [step, setStep] = useState<StepId>('register');
  const [csv, setCsv] = useState('');
  const [recipients, setRecipients] = useState<RecipientRow[]>([]);
  const [disperseHash, setDisperseHash] = useState<string | null>(null);
  const [balanceGate, setBalanceGate] = useState<BalanceGateSnapshot>({
    revealed: false,
    balance: undefined,
    isBusy: false,
  });

  const { data: isRegistered, refetch: refetchRegistered } = useIsRegistered({
    address: singleton,
    user: address,
  });

  const { data: approvals, refetch: refetchApprovals } = useHasApprovedSubwallets({
    address: singleton,
    user: address,
    token: token ?? '0x0000000000000000000000000000000000000000',
  });

  const { data: singletonOperator, refetch: refetchSingletonOperator } =
    useFactoryOperatorStatus(token, address, singleton);

  const register = useRegister({ address: singleton });
  const approveWallets = useApproveTokenOnWallets({ address: singleton });
  const { setFactoryOperator, isPending: settingSingletonOperator } =
    useSetFactoryOperator(token);

  const recipientAddresses = useMemo(
    () => recipients.map((r) => r.address),
    [recipients],
  );
  const amounts = useMemo(() => recipients.map((r) => r.amount), [recipients]);

  const { data: preflight, refetch: refetchPreflight } = usePreflightDisperse({
    address: singleton,
    user: address,
    token,
    recipients: recipientAddresses,
    amounts,
    mode: 'wallet',
  });

  const { data: walletBalance } = useBalance({ address });

  const disperse = useDisperse({
    address: singleton,
    encryptor: () => zamaSDK?.relayer,
  });

  const registerDone = isRegistered === true;
  const singletonOperatorDone = singletonOperator === true;
  const subwalletsApproved = approvals?.both === true;
  const approveDone = singletonOperatorDone && subwalletsApproved;
  const recipientsDone = recipients.length > 0;
  const preflightReady = preflight?.ready === true && approveDone;
  const disperseDone = Boolean(disperseHash);
  const totalPayout = useMemo(
    () => (recipients.length > 0 ? totalRecipientAmount(recipients) : 0n),
    [recipients],
  );
  const canDisperse = canFundWithBalance(balanceGate, totalPayout);
  const protocolFeeWei = preflight?.feeEth;
  const hasEnoughEthForFee =
    protocolFeeWei != null && walletBalance?.value != null
      ? walletBalance.value >= protocolFeeWei
      : undefined;

  const completed = useMemo(() => {
    const s = new Set<string>();
    if (registerDone) s.add('register');
    if (approveDone) s.add('approve');
    if (recipientsDone) s.add('recipients');
    if (preflightReady) s.add('preflight');
    if (disperseDone) s.add('disperse');
    return s;
  }, [registerDone, approveDone, recipientsDone, preflightReady, disperseDone]);

  useEffect(() => {
    if (registerDone && step === 'register') setStep('approve');
  }, [registerDone, step]);

  useEffect(() => {
    if (approveDone && step === 'approve') setStep('recipients');
  }, [approveDone, step]);

  useEffect(() => {
    setRecipients([]);
    setCsv('');
    setDisperseHash(null);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    if (isRegistered === true && step === 'register') {
      setStep('approve');
    }
  }, [token, isRegistered, step]);

  const onRegister = async () => {
    if (!token) {
      toast.error('Select a confidential token first');
      return;
    }
    try {
      toast.loading('Registering wallet pair…', { id: 'register' });
      await register.mutateAsync({ token });
      await invalidateDisperseQueries(queryClient);
      await refetchRegistered();
      setStep('approve');
      toast.success('Wallet pair registered', { id: 'register' });
    } catch (e) {
      toast.error(humanizeError(e), { id: 'register' });
    }
  };

  const onAllowSingleton = async () => {
    if (!token) {
      toast.error('Select a confidential token first');
      return;
    }
    try {
      toast.loading('Confirm setOperator in wallet…', { id: 'singleton-op' });
      const hash = await setFactoryOperator(singleton);
      if (publicClient) await waitForReceipt(publicClient, hash);
      await invalidateDisperseQueries(queryClient);
      await refetchSingletonOperator();
      toast.success('Disperse contract can use your confidential balance', { id: 'singleton-op' });
    } catch (e) {
      toast.error(humanizeError(e), { id: 'singleton-op' });
    }
  };

  const onApproveWallets = async () => {
    if (!token) {
      toast.error('Select a confidential token first');
      return;
    }
    try {
      toast.loading('Approving token on subwallets…', { id: 'approve' });
      await approveWallets.mutateAsync({ token });
      await invalidateDisperseQueries(queryClient);
      const [{ data: operatorOk }, { data: approvalState }] = await Promise.all([
        refetchSingletonOperator(),
        refetchApprovals(),
      ]);
      if (operatorOk === true && approvalState?.both === true) setStep('recipients');
      toast.success('Subwallets approved for token', { id: 'approve' });
    } catch (e) {
      toast.error(humanizeError(e), { id: 'approve' });
    }
  };

  const onRecipientsLoaded = (rows: RecipientRow[]) => {
    setRecipients(rows);
    setStep('preflight');
    void refetchPreflight();
  };

  const onDisperse = async () => {
    if (!token) return;
    try {
      const { data: operatorOk } = await refetchSingletonOperator();
      const { data: approvalState } = await refetchApprovals();
      if (operatorOk !== true || approvalState?.both !== true) {
        toast.error(
          'Complete Step 2 for this token: approve subwallets, then allow disperse on your balance.',
          { id: 'disperse' },
        );
        setStep('approve');
        return;
      }
      const { data: freshPreflight } = await refetchPreflight();
      if (!freshPreflight?.ready) {
        const reason =
          freshPreflight?.blockerErrors.map((e) => e.message).join(' ') ||
          'Preflight check failed. Fix the items above and try again.';
        toast.error(reason, { id: 'disperse' });
        return;
      }
      if (
        freshPreflight.feeEth > 0n &&
        walletBalance &&
        walletBalance.value < freshPreflight.feeEth
      ) {
        toast.error(
          `Need at least ${formatDisperseEthFee(freshPreflight.feeEth, recipients.length)} in your wallet for the protocol fee (plus network gas).`,
          { id: 'disperse' },
        );
        return;
      }
      toast.loading('Encrypting & dispersing…', { id: 'disperse' });
      const { hash } = await disperse.mutateAsync({
        token,
        mode: 'wallet',
        recipients: recipientAddresses,
        amounts,
      });
      setDisperseHash(hash);
      if (isSupabaseConfigured() && address) {
        try {
          await recordDisperseActivity({
            adminAddress: address,
            txHash: hash as Hex,
            recipientCount: recipients.length,
            totalAmount: totalPayout,
            tokenSymbol: selected?.symbol,
            singletonAddress: singleton,
          });
        } catch {
          /* history is best-effort */
        }
      }
      await invalidateDisperseQueries(queryClient);
      toast.success('Confidential disperse submitted', { id: 'disperse' });
      setStep('disperse');
    } catch (e) {
      toast.error(humanizeError(e), { id: 'disperse' });
    }
  };

  return (
    <div className={FLOW_PAGE_CLASS}>
      <section className="hero-gradient app-illustrated-hero app-illustrated-hero--disperse">
        <div className="app-illustrated-hero__copy">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Bulk payouts
          </p>
          <h1 className="mt-2 text-3xl font-semibold">Confidential disperse</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Bulk payout any Sepolia confidential token — amounts stay encrypted on-chain.
          </p>
        </div>
        <img
          className="app-illustrated-hero__image"
          src="/illustrations/confidrop-landing-sealed-token-drop.webp"
          alt=""
          aria-hidden="true"
        />
      </section>

      <TokenPairToolbar
        description="Pick the ERC-7984 token to disperse. Decrypt your balance before confirming — payout must fit within what you hold."
        balanceHint="Required before Disperse — compares your decrypted balance to the total payout."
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

          {step === 'register' && (
            <WizardSection
              title="Step 1 — Register wallet pair"
              description="One-time per wallet. Deploys two subwallets reused for every disperse — including 500+ recipients — and approves the token you pick here."
            >
              <DetailCardsPanel
                items={[
                  {
                    id: 'singleton',
                    label: 'Singleton',
                    value: singleton,
                    mono: true,
                  },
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
                    id: 'status',
                    label: 'Registration',
                    value:
                      isRegistered === undefined
                        ? 'Checking…'
                        : registerDone
                          ? 'Registered'
                          : 'Not registered',
                  },
                ]}
              />
              <Button
                className="mt-5"
                loading={register.isPending}
                disabled={registerDone || !token}
                onClick={() => void onRegister()}
              >
                {registerDone ? 'Already registered' : 'Register wallet pair'}
              </Button>
            </WizardSection>
          )}

          {step === 'approve' && (
            <WizardSection
              title="Step 2 — Token approvals"
              description={`Complete both steps for ${tokenLabel}. Do subwallet approval first, then allow the disperse contract on your balance.`}
            >
              <div className="mt-5 space-y-6">
                <div className="confidrop-panel p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                    2.1 — Approve subwallets
                  </p>
                  <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                    Lets the disperse contract use your two payout wallets for this token.
                  </p>
                  <DetailCardsPanel
                    className="mt-3"
                    items={[
                      {
                        id: 'w0',
                        label: 'Subwallet 0',
                        value: approvals?.wallet0 ? 'Approved' : 'Pending',
                      },
                      {
                        id: 'w1',
                        label: 'Subwallet 1',
                        value: approvals?.wallet1 ? 'Approved' : 'Pending',
                      },
                    ]}
                  />
                  <Button
                    className="mt-4"
                    loading={approveWallets.isPending}
                    disabled={!registerDone || subwalletsApproved || !token}
                    onClick={() => void onApproveWallets()}
                  >
                    {subwalletsApproved ? 'Subwallets approved' : 'Approve subwallets'}
                  </Button>
                </div>

                <div className="confidrop-panel p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                    2.2 — Allow disperse on your balance
                  </p>
                  <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                    One wallet signature so the contract can pull {tokenLabel} from your
                    confidential balance when you disperse.
                  </p>
                  <DetailCardsPanel
                    className="mt-3"
                    items={[
                      {
                        id: 'singleton-op',
                        label: 'Disperse contract',
                        value: singletonOperatorDone ? 'Allowed' : 'Pending',
                      },
                    ]}
                  />
                  <Button
                    className="mt-4"
                    variant="secondary"
                    loading={settingSingletonOperator}
                    disabled={!registerDone || singletonOperatorDone || !token}
                    onClick={() => void onAllowSingleton()}
                  >
                    {singletonOperatorDone
                      ? 'Disperse allowed on balance'
                      : 'Allow disperse on my balance'}
                  </Button>
                </div>
              </div>
            </WizardSection>
          )}

          {step === 'recipients' && (
            <WizardSection
              title="Step 3 — Recipient list"
              description="Paste rows or import .csv / .xls / .xlsx. Amounts use 6 decimals (1.5 tokens = 1500000). The SDK encrypts all amounts plus two subtotals in one batch."
            >
              <RecipientListEditor
                value={csv}
                onChange={setCsv}
                decimals={dec}
                onConfirm={onRecipientsLoaded}
                confirmLabel="Load & run preflight"
                loadedCount={recipients.length}
                loadedSummary={
                  recipients.length > 0
                    ? `${recipients.length} recipients · ${formatBalanceDisplay(totalRecipientAmount(recipients), dec)} total`
                    : undefined
                }
              />
              {totalPayout > 0n ? (
                <FundBalanceGuide
                  className="mt-4"
                  gate={balanceGate}
                  requiredAmount={totalPayout}
                  pair={selected}
                  actionLabel="disperse to these recipients"
                />
              ) : null}
            </WizardSection>
          )}

          {(step === 'preflight' || step === 'disperse') && (
            <WizardSection
              title={step === 'disperse' && disperseHash ? 'Done' : 'Step 4 — Preflight'}
              description="Preflight checks registration, subwallet operators, batch size, and ETH fee. It does not decrypt your balance — ensure the total payout is within what you hold."
            >
              {!recipients.length ? (
                <p className="text-sm text-[var(--color-text-tertiary)]">Load recipients first.</p>
              ) : (
                <>
                  <div className="confidrop-panel mb-4 p-4 sm:p-5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                      Total confidential payout
                    </p>
                    <div className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-1">
                      <p className="text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">
                        {formatBalanceDisplay(totalPayout, dec)}
                      </p>
                      {selected ? (
                        <span className="inline-flex items-center gap-2 pb-0.5 text-sm font-semibold">
                          <TokenAvatar
                            label={tokenLabel}
                            shielded
                            iconSlug={iconSlugForPair(selected)}
                            size="sm"
                          />
                          {tokenLabel}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
                      {recipients.length} recipient{recipients.length === 1 ? '' : 's'} · encrypted
                      on-chain when you confirm
                    </p>
                  </div>
                  <StatusCheckPanel
                    items={[
                      {
                        id: 'registered',
                        label: 'Registration',
                        value: preflight?.isUserRegistered,
                        passLabel: 'Registered',
                        failLabel: 'Not registered',
                      },
                      {
                        id: 'approved',
                        label: 'Subwallets',
                        value: preflight?.hasApprovedSubwallets.both,
                        passLabel: 'Approved',
                        failLabel: 'Not approved',
                      },
                      {
                        id: 'singleton-op',
                        label: 'Disperse on your balance',
                        value: singletonOperatorDone,
                        passLabel: 'Allowed',
                        failLabel: 'Pending',
                      },
                      {
                        id: 'batch',
                        label: 'Batch',
                        value: preflight?.batchOk,
                        passLabel: 'Ready',
                        failLabel: 'Invalid',
                      },
                      {
                        id: 'fee',
                        label: 'Protocol ETH fee',
                        value: hasEnoughEthForFee,
                        passLabel:
                          protocolFeeWei != null
                            ? formatDisperseEthFee(protocolFeeWei, recipients.length)
                            : 'OK',
                        failLabel:
                          protocolFeeWei != null
                            ? `Need ${formatDisperseEthFee(protocolFeeWei, recipients.length)}`
                            : 'Insufficient ETH',
                        pendingLabel: 'Checking…',
                      },
                      {
                        id: 'ready',
                        label: 'Preflight',
                        value: preflight?.ready && approveDone,
                        passLabel: 'Ready to disperse',
                        failLabel: 'Blocked',
                      },
                    ]}
                  >
                    {preflight && (!preflight.ready || !approveDone) ? (
                      <ul className="space-y-1 text-xs text-[var(--color-error)]">
                        {!approveDone ? (
                          <li className="confidrop-callout confidrop-callout--error px-3 py-2">
                            Complete Step 2 for {tokenLabel}: approve subwallets (2.1), then allow
                            disperse on your balance (2.2).
                          </li>
                        ) : null}
                        {preflight.blockerErrors.map((err) => (
                          <li
                            key={err.code + err.message}
                            className="confidrop-callout confidrop-callout--error px-3 py-2"
                          >
                            {err.message}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {protocolFeeWei != null && recipients.length > 0 ? (
                      <p className="mt-3 text-xs text-[var(--color-text-tertiary)]">
                        Sent with the disperse transaction (protocol fee, not network gas). Typical
                        Sepolia default is about 0.01 ETH per recipient.
                      </p>
                    ) : null}
                  </StatusCheckPanel>
                  <FundBalanceGuide
                    className="mt-4"
                    gate={balanceGate}
                    requiredAmount={totalPayout}
                    pair={selected}
                    actionLabel="disperse confidential tokens"
                  />
                  <ZamaGate>
                    <Button
                      className="mt-5"
                      loading={disperse.isPending}
                      disabled={!preflightReady || Boolean(disperseHash) || !canDisperse}
                      onClick={() => void onDisperse()}
                    >
                      {disperseHash ? 'Disperse complete' : 'Disperse confidential tokens'}
                    </Button>
                  </ZamaGate>
                  {disperseHash ? (
                    <p className="mt-3 font-mono text-xs text-[var(--color-success)]">
                      Tx: {disperseHash}
                    </p>
                  ) : null}
                </>
              )}
            </WizardSection>
          )}
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
