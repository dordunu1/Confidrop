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
import { DISPERSE_PAGE_CLASS } from '@/lib/pageLayout';
import { TOKENOPS_CONTRACTS, CONFIDENTIAL_DECIMALS } from '@/lib/contracts';
import { formatBalanceDisplay, formatDisperseEthFee, formatDisperseTokenFee } from '@/lib/formatBalance';
import { humanizeError } from '@/lib/humanizeError';
import {
  type DisperseMode,
  type DisperseWizardStepId,
  disperseStepLabel,
  getDisperseWizardSteps,
  getNextStepAfterMode,
  getDisperseModeMeta,
  isDisperseWizardStepValid,
  isWithinPolicyBatchCap,
  maxRecipientsForMode,
  modeRequiresRegistration,
  modeRequiresSubwalletApproval,
  policyBatchCapExceededMessage,
} from '@/lib/disperseModes';
import { shieldedLabel } from '@/lib/tokenLabels';
import {
  totalRecipientAmount,
  type RecipientRow,
} from '@/lib/recipients';
import { useOptionalZamaSDK } from '@/providers/ZamaSdkProvider';
import { WalletGate } from '@/components/wizard/WalletGate';
import { SepoliaGate } from '@/components/wizard/SepoliaGate';
import { ZamaGate } from '@/components/wizard/ZamaGate';
import { WizardSection, WizardStepGrid } from '@/components/wizard/WizardStepGrid';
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
import { DisperseModeSelector } from '@/components/disperse/DisperseModeSelector';
import { DisperseSuccessModal } from '@/components/disperse/DisperseSuccessModal';
import { DisperseFeeInfoContent } from '@/components/disperse/DisperseFeeExplainer';
import { InfoPopover } from '@/components/ui/InfoPopover';
import { cn } from '@/lib/utils';

function txHashFromMutationResult(result: unknown): Hex | undefined {
  if (typeof result === 'string' && result.startsWith('0x')) return result as Hex;
  if (result && typeof result === 'object') {
    const record = result as Record<string, unknown>;
    if (typeof record.hash === 'string') return record.hash as Hex;
    if (typeof record.txHash === 'string') return record.txHash as Hex;
  }
  return undefined;
}

async function pollUntilReady(
  check: () => Promise<boolean>,
  attempts = 40,
  delayMs = 500,
): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    if (await check()) return true;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return false;
}

import { DisperseModeInfoContent } from '@/components/disperse/DisperseModeInfoContent';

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

  const [step, setStep] = useState<DisperseWizardStepId>('mode');
  const [hasConfirmedMode, setHasConfirmedMode] = useState(false);
  const [csv, setCsv] = useState('');
  const [recipients, setRecipients] = useState<RecipientRow[]>([]);
  const [disperseHash, setDisperseHash] = useState<string | null>(null);
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [disperseMode, setDisperseMode] = useState<DisperseMode>('wallet');
  const [awaitingSubwalletConfirm, setAwaitingSubwalletConfirm] = useState(false);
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
    mode: disperseMode,
  });

  const { data: walletBalance } = useBalance({ address });

  const disperse = useDisperse({
    address: singleton,
    encryptor: () => zamaSDK?.relayer,
  });

  const registerDone = isRegistered === true;
  const singletonOperatorDone = singletonOperator === true;
  const subwalletsApproved = approvals?.both === true;
  const subwalletActionBusy = approveWallets.isPending || awaitingSubwalletConfirm;
  const singletonOpActive =
    Boolean(token) &&
    !singletonOperatorDone &&
    (!modeRequiresSubwalletApproval(disperseMode) || subwalletsApproved) &&
    (!modeRequiresRegistration(disperseMode) || registerDone);
  const subwalletStepActive =
    modeRequiresSubwalletApproval(disperseMode) && registerDone && !subwalletsApproved;
  const walletModeApprovalsDone = singletonOperatorDone && subwalletsApproved;
  const directModeApprovalsDone = singletonOperatorDone;
  const modeMeta = getDisperseModeMeta(disperseMode);
  const wizardSteps = useMemo(() => getDisperseWizardSteps(disperseMode), [disperseMode]);
  const disperseDone = Boolean(disperseHash);
  const totalPayout = useMemo(
    () => (recipients.length > 0 ? totalRecipientAmount(recipients) : 0n),
    [recipients],
  );
  const canDisperse = canFundWithBalance(balanceGate, totalPayout);
  const stepsNeedingBalanceReveal =
    step === 'recipients' || step === 'preflight' || step === 'disperse';
  const withinPolicyBatch = isWithinPolicyBatchCap(disperseMode, recipients.length);
  const batchCapMessage = policyBatchCapExceededMessage(disperseMode, recipients.length);
  const modeApprovalsDone =
    disperseMode === 'direct' ? directModeApprovalsDone : walletModeApprovalsDone;
  const recipientsDone = recipients.length > 0;
  const tokenFeeAmount = preflight?.feeTokenAmount ?? 0n;
  const totalWithTokenFee = totalPayout + tokenFeeAmount;
  const usesEthProtocolFee = disperseMode === 'wallet' || disperseMode === 'direct';
  const protocolFeeWei = usesEthProtocolFee ? preflight?.feeEth : 0n;
  const hasEnoughEthForFee =
    !usesEthProtocolFee ||
    (protocolFeeWei != null &&
      walletBalance?.value != null &&
      walletBalance.value >= protocolFeeWei);
  const hasEnoughForTokenFee =
    disperseMode !== 'wallet-token-fee' ||
    canFundWithBalance(balanceGate, totalWithTokenFee);
  const sdkPreflightReady = preflight?.ready === true;
  const preflightReady =
    sdkPreflightReady &&
    modeApprovalsDone &&
    withinPolicyBatch &&
    hasEnoughEthForFee !== false &&
    hasEnoughForTokenFee &&
    canDisperse;

  const completed = useMemo(() => {
    const s = new Set<string>();
    if (hasConfirmedMode) s.add('mode');
    if (modeRequiresRegistration(disperseMode) && registerDone) s.add('register');
    if (modeApprovalsDone) s.add('approve');
    if (recipientsDone) s.add('recipients');
    if (preflightReady) s.add('preflight');
    if (disperseDone) s.add('disperse');
    return s;
  }, [
    hasConfirmedMode,
    disperseMode,
    registerDone,
    modeApprovalsDone,
    recipientsDone,
    preflightReady,
    disperseDone,
  ]);

  const onModeChange = (mode: DisperseMode) => {
    const cap = maxRecipientsForMode(mode);
    if (recipients.length > cap) {
      setRecipients([]);
      setCsv('');
      toast(`Recipient list cleared — ${getDisperseModeMeta(mode).title} allows at most ${cap} per transaction.`);
    }
    setDisperseMode(mode);
    if (hasConfirmedMode && step !== 'mode' && !isDisperseWizardStepValid(mode, step)) {
      setStep(getNextStepAfterMode(mode));
    }
  };

  const onContinueFromMode = () => {
    setHasConfirmedMode(true);
    if (modeApprovalsDone) {
      setStep('recipients');
    } else if (modeRequiresRegistration(disperseMode) && registerDone) {
      setStep('approve');
    } else {
      setStep(getNextStepAfterMode(disperseMode));
    }
  };

  useEffect(() => {
    if (!modeRequiresRegistration(disperseMode)) return;
    if (registerDone && step === 'register') setStep('approve');
  }, [registerDone, step, disperseMode]);

  useEffect(() => {
    if (step !== 'approve') return;
    if (modeRequiresSubwalletApproval(disperseMode) && walletModeApprovalsDone) {
      setStep('recipients');
    } else if (!modeRequiresSubwalletApproval(disperseMode) && directModeApprovalsDone) {
      setStep('recipients');
    }
  }, [walletModeApprovalsDone, directModeApprovalsDone, step, disperseMode]);

  useEffect(() => {
    setRecipients([]);
    setCsv('');
    setDisperseHash(null);
    setSuccessModalOpen(false);
    setStep('mode');
    setHasConfirmedMode(false);
    setAwaitingSubwalletConfirm(false);
  }, [token]);

  useEffect(() => {
    if (!token || !hasConfirmedMode || !modeRequiresRegistration(disperseMode)) return;
    if (isRegistered === true && step === 'register') {
      setStep('approve');
    }
  }, [token, isRegistered, step, disperseMode, hasConfirmedMode]);

  useEffect(() => {
    if (recipientAddresses.length > 0 && amounts.length > 0) {
      void refetchPreflight();
    }
  }, [disperseMode, recipientAddresses.length, amounts.length, refetchPreflight]);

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
      toast.loading('Confirm in wallet…', { id: 'singleton-op' });
      const hash = await setFactoryOperator(singleton);
      toast.loading('Awaiting confirmation…', { id: 'singleton-op' });
      if (publicClient) await waitForReceipt(publicClient, hash);
      await invalidateDisperseQueries(queryClient);
      const confirmed = await pollUntilReady(async () => {
        const { data } = await refetchSingletonOperator();
        return data === true;
      });
      if (!confirmed) {
        throw new Error('Operator approval not reflected on-chain yet. Try again in a moment.');
      }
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
    setAwaitingSubwalletConfirm(true);
    try {
      toast.loading('Confirm in wallet…', { id: 'approve' });
      const result = await approveWallets.mutateAsync({ token });
      const hash = txHashFromMutationResult(result);
      toast.loading('Awaiting confirmation…', { id: 'approve' });
      if (publicClient && hash) {
        await waitForReceipt(publicClient, hash);
      }
      await invalidateDisperseQueries(queryClient);
      const confirmed = await pollUntilReady(async () => {
        const { data } = await refetchApprovals();
        return data?.both === true;
      });
      if (!confirmed) {
        throw new Error('Subwallet approvals not reflected on-chain yet. Try again in a moment.');
      }
      toast.success('Subwallets approved for token', { id: 'approve' });
    } catch (e) {
      toast.error(humanizeError(e), { id: 'approve' });
    } finally {
      setAwaitingSubwalletConfirm(false);
    }
  };

  const onRecipientsLoaded = (rows: RecipientRow[]) => {
    setRecipients(rows);
    setStep('preflight');
    void refetchPreflight();
  };

  const onDisperse = async () => {
    if (!token) return;
    if (!withinPolicyBatch && batchCapMessage) {
      toast.error(batchCapMessage, { id: 'disperse' });
      return;
    }
    try {
      const { data: operatorOk } = await refetchSingletonOperator();
      const { data: approvalState } = await refetchApprovals();
      if (disperseMode === 'direct') {
        if (operatorOk !== true) {
          toast.error(
            'Direct mode needs allow-disperse on your confidential balance before sending.',
            { id: 'disperse' },
          );
          setStep('approve');
          return;
        }
      } else if (operatorOk !== true || approvalState?.both !== true) {
        toast.error(
          'Complete token approvals for this token before dispersing.',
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
        usesEthProtocolFee &&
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
        mode: disperseMode,
        recipients: recipientAddresses,
        amounts,
      });
      setDisperseHash(hash);
      setStep('disperse');
      if (publicClient) {
        toast.loading('Waiting for on-chain confirmation…', { id: 'disperse' });
        await waitForReceipt(publicClient, hash);
      }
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
      setSuccessModalOpen(true);
      toast.success('Confidential disperse confirmed', { id: 'disperse' });
    } catch (e) {
      toast.error(humanizeError(e), { id: 'disperse' });
    }
  };

  return (
    <div className={DISPERSE_PAGE_CLASS}>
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
        balanceHint={
          stepsNeedingBalanceReveal && !balanceGate.revealed
            ? 'Opening your wallet to decrypt balance…'
            : 'Required before Disperse — compares your decrypted balance to the total payout.'
        }
        autoReveal={stepsNeedingBalanceReveal}
        onBalanceGateChange={setBalanceGate}
      />

      <WalletGate>
        <SepoliaGate>
          <WizardStepGrid
            steps={wizardSteps}
            currentId={step}
            completedIds={completed}
            onStepClick={(id) => {
              if (isDisperseWizardStepValid(disperseMode, id)) {
                setStep(id);
              }
            }}
          />

          {step === 'mode' && (
            <>
              <div className="disperse-mode-toolbar">
                <DisperseModeSelector
                  value={disperseMode}
                  recipientCount={recipients.length}
                  onChange={onModeChange}
                />
              </div>
              <WizardSection
                title={disperseStepLabel(disperseMode, 'mode', 'Choose disperse mode')}
                description="Your choice sets the wizard steps, recipient cap, and how protocol fees are charged."
              >
                <div className="confidrop-panel w-full p-4 sm:p-5">
                <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                  {modeMeta.summary}
                </p>
                <ul className="mt-3 space-y-1.5 text-sm text-[var(--color-text-secondary)]">
                  {modeMeta.howItWorks.map((line) => (
                    <li key={line} className="flex gap-2">
                      <span className="text-[var(--color-primary)]" aria-hidden>
                        •
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-xs text-[var(--color-text-tertiary)]">
                  {modeMeta.setupNote}
                </p>
              </div>
              <Button className="mt-2 self-center" onClick={onContinueFromMode}>
                Continue with {modeMeta.title}
              </Button>
            </WizardSection>
            </>
          )}

          {step === 'register' && (
            <WizardSection
              title={disperseStepLabel(disperseMode, 'register', 'Register wallet pair')}
              description="One-time per wallet for this mode. Deploys two subwallets reused for every disperse (up to 30 recipients per tx)."
            >
              <DetailCardsPanel
                className="w-full"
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
                className="mt-5 self-center"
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
              title={disperseStepLabel(
                disperseMode,
                'approve',
                modeRequiresSubwalletApproval(disperseMode)
                  ? 'Token approvals'
                  : 'Allow disperse on your balance',
              )}
              description={
                modeRequiresSubwalletApproval(disperseMode)
                  ? `Complete both approvals for ${tokenLabel} before loading recipients.`
                  : `Direct mode only needs one wallet signature so the disperse contract can pull ${tokenLabel} from your confidential balance.`
              }
            >
              <div className="mt-5 w-full space-y-6">
                {modeRequiresSubwalletApproval(disperseMode) ? (
                  <div
                    className={cn(
                      'confidrop-panel p-4',
                      subwalletStepActive && 'confidrop-panel--next-step',
                    )}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                      Approve subwallets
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
                          value: approvals?.wallet0
                            ? 'Approved'
                            : subwalletActionBusy
                              ? 'Confirming…'
                              : 'Pending',
                        },
                        {
                          id: 'w1',
                          label: 'Subwallet 1',
                          value: approvals?.wallet1
                            ? 'Approved'
                            : subwalletActionBusy
                              ? 'Confirming…'
                              : 'Pending',
                        },
                      ]}
                    />
                    <Button
                      className="mt-4"
                      variant="primary"
                      loading={subwalletActionBusy}
                      loadingText="Awaiting confirmation…"
                      disabled={!registerDone || subwalletsApproved || !token || subwalletActionBusy}
                      onClick={() => void onApproveWallets()}
                    >
                      {subwalletsApproved ? 'Subwallets approved' : 'Approve subwallets'}
                    </Button>
                  </div>
                ) : null}

                <div
                  className={cn(
                    'confidrop-panel p-4',
                    singletonOpActive && 'confidrop-panel--next-step',
                  )}
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                    {modeRequiresSubwalletApproval(disperseMode)
                      ? 'Allow disperse on your balance'
                      : 'Operator approval'}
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
                        value: singletonOperatorDone
                          ? 'Allowed'
                          : settingSingletonOperator
                            ? 'Confirming…'
                            : 'Pending',
                      },
                    ]}
                  />
                  <Button
                    className="mt-4"
                    variant={singletonOpActive ? 'primary' : 'secondary'}
                    loading={settingSingletonOperator}
                    loadingText="Awaiting confirmation…"
                    disabled={!singletonOpActive || settingSingletonOperator}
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
              title={disperseStepLabel(disperseMode, 'recipients', 'Recipient list')}
              description={`Paste rows or import .csv / .xls / .xlsx. ${modeMeta.title} allows up to ${modeMeta.batchCap} recipients per transaction. Amounts use 6 decimals (1.5 tokens = 1500000).`}
            >
              <RecipientListEditor
                className="recipient-list-editor--disperse"
                value={csv}
                onChange={setCsv}
                decimals={dec}
                maxRecipients={modeMeta.batchCap}
                onConfirm={onRecipientsLoaded}
                confirmLabel="Load & run preflight"
                previewEyebrow="Recipients preview"
                readyFilterLabel="To send"
                loadedCount={recipients.length}
                loadedSummary={
                  recipients.length > 0
                    ? `${recipients.length} recipients · ${formatBalanceDisplay(totalRecipientAmount(recipients), dec)} total`
                    : undefined
                }
              />
              {totalPayout > 0n ? (
                <FundBalanceGuide
                  className="mt-4 w-full"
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
              title={
                step === 'disperse' && disperseHash
                  ? 'Done'
                  : disperseStepLabel(disperseMode, 'preflight', 'Preflight')
              }
              description="Review batch caps, protocol fees, and readiness checks before you encrypt and send."
            >
              {!recipients.length ? (
                <p className="text-sm text-[var(--color-text-tertiary)]">Load recipients first.</p>
              ) : (
                <>
                  <div className="mb-4 flex w-full flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      {modeMeta.title}
                    </span>
                    <span className="text-[var(--color-text-tertiary)]">
                      · up to {modeMeta.batchCap} recipients
                    </span>
                    <button
                      type="button"
                      className="text-xs font-semibold text-[var(--color-primary)] underline-offset-2 hover:underline"
                      onClick={() => setStep('mode')}
                    >
                      Change mode
                    </button>
                    <InfoPopover label={`About ${modeMeta.title}`}>
                      <DisperseModeInfoContent mode={disperseMode} recipientCount={recipients.length} />
                    </InfoPopover>
                  </div>

                  <div className="confidrop-panel mb-4 w-full p-4 sm:p-5">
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
                    className="w-full"
                    items={[
                      ...(disperseMode !== 'direct'
                        ? [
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
                          ]
                        : [
                            {
                              id: 'registered',
                              label: 'Registration',
                              detail: 'Not required',
                            },
                            {
                              id: 'approved',
                              label: 'Subwallets',
                              detail: 'Not used',
                            },
                          ]),
                      {
                        id: 'singleton-op',
                        label:
                          disperseMode === 'direct'
                            ? 'Operator on your balance'
                            : 'Disperse on your balance',
                        value:
                          disperseMode === 'direct'
                            ? preflight?.hasApprovedSingleton
                            : singletonOperatorDone,
                        passLabel: 'Allowed',
                        failLabel: 'Pending',
                      },
                      {
                        id: 'batch',
                        label: `Batch (${modeMeta.batchCap} max)`,
                        value: withinPolicyBatch && preflight?.batchOk !== false,
                        passLabel: `${recipients.length} / ${modeMeta.batchCap}`,
                        failLabel: `${recipients.length} / ${modeMeta.batchCap}`,
                      },
                      ...(usesEthProtocolFee
                        ? [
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
                          ]
                        : [
                            {
                              id: 'token-fee',
                              label: 'Protocol token fee',
                              value: hasEnoughForTokenFee,
                              passLabel: formatDisperseTokenFee(
                                tokenFeeAmount,
                                dec,
                                tokenLabel,
                                totalPayout,
                              ),
                              failLabel: 'Insufficient balance for payout + fee',
                              pendingLabel: 'Checking…',
                            },
                            {
                              id: 'fee',
                              label: 'Protocol ETH fee',
                              detail: '0 ETH (token-fee mode)',
                            },
                          ]),
                      {
                        id: 'ready',
                        label: 'Preflight',
                        value: preflightReady,
                        passLabel: 'Ready to disperse',
                        failLabel: 'Blocked',
                      },
                    ]}
                  >
                    {batchCapMessage ? (
                      <p className="confidrop-callout confidrop-callout--error px-3 py-2 text-xs">
                        {batchCapMessage}
                      </p>
                    ) : null}
                    {preflight && (!preflightReady || !modeApprovalsDone) ? (
                      <ul className="space-y-1 text-xs text-[var(--color-error)]">
                        {!modeApprovalsDone ? (
                          <li className="confidrop-callout confidrop-callout--error px-3 py-2">
                            {disperseMode === 'direct'
                              ? `Complete the allow-disperse step for ${tokenLabel}.`
                              : `Complete token approvals for ${tokenLabel}: approve subwallets, then allow disperse on your balance.`}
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
                    {recipients.length > 0 ? (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-tertiary)]">
                        <span>
                          {usesEthProtocolFee
                            ? 'Protocol ETH fee is sent with the disperse transaction (not network gas).'
                            : 'Protocol fee is charged in the confidential token (not ETH on this transaction).'}
                        </span>
                        <InfoPopover label="Where protocol fees go" align="end">
                          <DisperseFeeInfoContent mode={disperseMode} />
                        </InfoPopover>
                      </div>
                    ) : null}
                  </StatusCheckPanel>
                  <FundBalanceGuide
                    className="mt-4 w-full"
                    gate={balanceGate}
                    requiredAmount={
                      disperseMode === 'wallet-token-fee' ? totalWithTokenFee : totalPayout
                    }
                    pair={selected}
                    actionLabel="disperse confidential tokens"
                  />
                  <ZamaGate>
                    <Button
                      className="mt-5 self-center"
                      loading={disperse.isPending}
                      disabled={!preflightReady || Boolean(disperseHash) || !canDisperse}
                      onClick={() => void onDisperse()}
                    >
                      {disperseHash ? 'Disperse complete' : 'Disperse confidential tokens'}
                    </Button>
                  </ZamaGate>
                </>
              )}
            </WizardSection>
          )}

          {disperseHash ? (
            <DisperseSuccessModal
              open={successModalOpen}
              onClose={() => setSuccessModalOpen(false)}
              txHash={disperseHash}
              recipientCount={recipients.length}
              totalPayoutLabel={formatBalanceDisplay(totalPayout, dec)}
              tokenLabel={tokenLabel}
              mode={disperseMode}
            />
          ) : null}
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
