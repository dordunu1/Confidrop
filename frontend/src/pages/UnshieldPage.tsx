import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { findUnwrapRequested } from '@zama-fhe/sdk';
import { type Hex, parseUnits, zeroAddress } from 'viem';
import { useAccount, useChainId, usePublicClient } from 'wagmi';
import {
  clearPendingUnshield,
  savePendingUnshield,
  useAllow,
  useConfidentialBalance,
  useFinalizeUnwrap,
  useIsAllowed,
  usePublicDecrypt,
  useUnwrap,
  useWrapperDiscovery,
  useZamaSDK,
} from '@zama-fhe/react-sdk';
import toast from 'react-hot-toast';
import { ShieldOff } from 'lucide-react';
import { useMergedRegistryPairs } from '@/hooks/useMergedRegistryPairs';
import { SEPOLIA_CHAIN_ID } from '@/lib/chains';
import { PAIR_QUERY_KEY, pairFromQuery } from '@/lib/pairSelection';
import { shieldedLabel, unshieldedLabel } from '@/lib/tokenLabels';
import { zamaHumanizeError } from '@/lib/zamaHumanizeError';
import { formatAmountForInput, formatBalanceDisplay } from '@/lib/formatBalance';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import { useRefreshBalances } from '@/hooks/useRefreshBalances';
import { TokenPicker } from '@/components/tokens/TokenPicker';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StepCard } from '@/components/ui/StepCard';
import { SwapFlowCard } from '@/components/tokens/SwapFlowCard';
import { SwapFlowPanel } from '@/components/tokens/SwapFlowPanel';
import { FLOW_PAGE_CLASS } from '@/lib/pageLayout';
import { SepoliaGate } from '@/components/wizard/SepoliaGate';
import { WalletGate } from '@/components/wizard/WalletGate';
import { DecryptingIndicator } from '@/components/ui/DecryptingIndicator';

type UnshieldPhase = 'unwrap' | 'decrypt' | 'finalize';

type StepProgress = Record<UnshieldPhase, boolean>;

const INITIAL_PROGRESS: StepProgress = {
  unwrap: false,
  decrypt: false,
  finalize: false,
};

export function UnshieldPage() {
  const { isConnected, address } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient({ chainId });
  const [params, setParams] = useSearchParams();
  const { pairs } = useMergedRegistryPairs();
  const selected = useMemo(
    () => pairFromQuery(pairs, params.get(PAIR_QUERY_KEY)),
    [pairs, params],
  );

  const [amount, setAmount] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [decryptingBalance, setDecryptingBalance] = useState(false);
  const [stepProgress, setStepProgress] = useState<StepProgress>(INITIAL_PROGRESS);
  const [activeStep, setActiveStep] = useState<UnshieldPhase | null>(null);
  const [unwrapTxHash, setUnwrapTxHash] = useState<Hex | null>(null);
  const [burnAmountHandle, setBurnAmountHandle] = useState<Hex | null>(null);
  const [readyToFinalize, setReadyToFinalize] = useState(false);
  const decryptStartedForTx = useRef<Hex | null>(null);

  const confAddr = selected?.confidential;

  const { data: wrapperFromRegistry } = useWrapperDiscovery({
    tokenAddress: confAddr ?? zeroAddress,
    erc20Address: selected?.underlying,
  });

  const zamaConfig = useMemo(() => {
    if (!confAddr) return { tokenAddress: zeroAddress };
    const w = wrapperFromRegistry;
    if (w != null && w !== zeroAddress && w !== confAddr) {
      return { tokenAddress: confAddr, wrapperAddress: w };
    }
    return { tokenAddress: confAddr };
  }, [confAddr, wrapperFromRegistry]);

  const { data: allowedRaw, isLoading: allowCheckLoading } = useIsAllowed({
    contractAddresses: [confAddr ?? zeroAddress],
  });
  const allowed = confAddr ? allowedRaw : false;
  const { mutateAsync: allow, isPending: isAllowing } = useAllow();
  const [balanceRequested, setBalanceRequested] = useState(false);
  const {
    data: confBal,
    isLoading: confLoading,
    error: confBalError,
  } = useConfidentialBalance(
    { tokenAddress: confAddr ?? zeroAddress },
    { enabled: balanceRequested && Boolean(confAddr) && isConnected },
  );

  const sdk = useZamaSDK();
  const { mutateAsync: unwrap, isPending: unwrapping } = useUnwrap(zamaConfig);
  const { mutateAsync: publicDecrypt, isPending: publicDecrypting } = usePublicDecrypt();
  const { mutateAsync: finalizeUnwrap, isPending: finalizing } = useFinalizeUnwrap(zamaConfig);
  const { refresh } = useRefreshBalances();

  const dec = CONFIDENTIAL_DECIMALS;
  const parsedAmount = useMemo(() => {
    try {
      if (!amount.trim()) return null;
      return parseUnits(amount.trim(), dec);
    } catch {
      return null;
    }
  }, [amount, dec]);

  const hasAmount = Boolean(amount.trim());
  const flowBusy = unwrapping || publicDecrypting || finalizing;

  const insufficientBalance = useMemo(() => {
    if (!parsedAmount || parsedAmount <= 0n) return false;
    if (!revealed || confBal === undefined) return false;
    return parsedAmount > (confBal as bigint);
  }, [parsedAmount, revealed, confBal]);

  const resetFlowSteps = () => {
    setStepProgress(INITIAL_PROGRESS);
    setActiveStep(null);
    setUnwrapTxHash(null);
    setBurnAmountHandle(null);
    setReadyToFinalize(false);
    decryptStartedForTx.current = null;
  };

  useEffect(() => {
    setAmount('');
    setRevealed(false);
    setDecryptingBalance(false);
    setBalanceRequested(false);
    resetFlowSteps();
  }, [confAddr, chainId]);

  useEffect(() => {
    if (confBalError && balanceRequested) {
      toast.error(zamaHumanizeError(confBalError));
      setRevealed(false);
      setDecryptingBalance(false);
      setBalanceRequested(false);
    }
  }, [confBalError, balanceRequested]);

  useEffect(() => {
    if (!balanceRequested || confLoading) return;
    if (confBalError) return;
    if (confBal !== undefined) {
      setRevealed(true);
      setDecryptingBalance(false);
    }
  }, [balanceRequested, confLoading, confBalError, confBal]);

  useEffect(() => {
    if (!unwrapTxHash || !publicClient || !confAddr) return;
    if (decryptStartedForTx.current === unwrapTxHash) return;
    decryptStartedForTx.current = unwrapTxHash;

    let cancelled = false;

    void (async () => {
      setActiveStep('decrypt');
      toast.loading('Decrypting burnt amount…', { id: 'unsh' });
      try {
        const receipt = await publicClient.waitForTransactionReceipt({ hash: unwrapTxHash });
        if (cancelled) return;

        const event = findUnwrapRequested(receipt.logs);
        if (!event?.encryptedAmount) {
          throw new Error('No UnwrapRequested event in unwrap receipt.');
        }

        const handle = event.encryptedAmount as Hex;
        await publicDecrypt([handle]);
        if (cancelled) return;

        setBurnAmountHandle(handle);
        setStepProgress((p) => ({ ...p, decrypt: true }));
        setReadyToFinalize(true);
        setActiveStep(null);
        toast.success('Proof ready — click Finalize unwrap in your wallet', { id: 'unsh' });
      } catch (e) {
        if (!cancelled) {
          toast.error(zamaHumanizeError(e), { id: 'unsh' });
          resetFlowSteps();
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [unwrapTxHash, publicClient, confAddr, publicDecrypt]);

  const wrongChain = isConnected && chainId !== SEPOLIA_CHAIN_ID;

  const onReveal = async () => {
    if (!confAddr || !address || allowCheckLoading) return;
    if (revealed) {
      setRevealed(false);
      setDecryptingBalance(false);
      setBalanceRequested(false);
      return;
    }
    if (decryptingBalance || confLoading) return;
    setDecryptingBalance(true);
    try {
      if (allowed !== true) {
        await allow([confAddr]);
      }
      setBalanceRequested(true);
    } catch (e) {
      toast.error(zamaHumanizeError(e));
      setRevealed(false);
      setDecryptingBalance(false);
      setBalanceRequested(false);
    }
  };

  const onRunUnwrap = async () => {
    if (!amount.trim() || !selected) return;
    if (insufficientBalance) {
      toast.error('Insufficient balance for this amount.');
      return;
    }
    try {
      const amt = parseUnits(amount.trim(), dec);
      resetFlowSteps();
      setActiveStep('unwrap');
      toast.loading('Encrypting & burning…', { id: 'unsh' });

      const unwrapResult = await unwrap({ amount: amt });
      const txHash =
        typeof unwrapResult === 'string' ? unwrapResult : unwrapResult.txHash;

      if (confAddr) {
        await savePendingUnshield(sdk.storage, confAddr, txHash);
      }

      setStepProgress((p) => ({ ...p, unwrap: true }));
      setUnwrapTxHash(txHash);
      toast.loading('Burn submitted — fetching decryption proof…', { id: 'unsh' });
    } catch (e) {
      resetFlowSteps();
      toast.error(zamaHumanizeError(e), { id: 'unsh' });
    }
  };

  const onFinalizeClick = async () => {
    if (!burnAmountHandle || !selected) return;
    try {
      setActiveStep('finalize');
      toast.loading('Confirm finalize in wallet…', { id: 'unsh' });

      await finalizeUnwrap({ burnAmountHandle });

      if (confAddr) {
        await clearPendingUnshield(sdk.storage, confAddr);
      }

      setStepProgress({ unwrap: true, decrypt: true, finalize: true });
      setReadyToFinalize(false);
      setUnwrapTxHash(null);
      setBurnAmountHandle(null);
      decryptStartedForTx.current = null;
      setAmount('');
      await refresh();
      setRevealed(false);
      setDecryptingBalance(false);
      setBalanceRequested(false);
      setActiveStep(null);
      toast.success(`Unshielded → ${unshieldedLabel(selected)}`, { id: 'unsh' });
    } catch (e) {
      setActiveStep('finalize');
      toast.error(zamaHumanizeError(e), { id: 'unsh' });
    }
  };

  const onPrimaryAction = () => {
    if (readyToFinalize) void onFinalizeClick();
    else void onRunUnwrap();
  };

  const maxConf =
    typeof confBal === 'bigint' && confBal > 0n ? formatAmountForInput(confBal, dec) : null;

  const balanceDecryptBusy = decryptingBalance || isAllowing || (balanceRequested && confLoading);

  const primaryButtonLabel = (() => {
    if (!selected) return 'Select a token';
    if (!hasAmount) return 'Enter an amount';
    if (!revealed) return 'Decrypt balance first';
    if (insufficientBalance) return 'Insufficient balance';
    if (finalizing) return 'Finalizing unwrap…';
    if (publicDecrypting || (unwrapTxHash && !readyToFinalize && !finalizing)) {
      return 'Decrypting burnt amount…';
    }
    if (readyToFinalize) return 'Finalize unwrap';
    if (unwrapping) return 'Encrypting & burning…';
    return 'Unshield tokens';
  })();

  const primaryDisabled =
    !selected ||
    !hasAmount ||
    !revealed ||
    insufficientBalance ||
    unwrapping ||
    publicDecrypting ||
    (Boolean(unwrapTxHash) && !readyToFinalize) ||
    finalizing;

  return (
    <div className={FLOW_PAGE_CLASS}>
      <section className="hero-gradient app-illustrated-hero app-illustrated-hero--shield">
        <div className="app-illustrated-hero__copy">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Token privacy
          </p>
          <h1 className="mt-2 text-3xl font-semibold">Unshield tokens</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Burn confidential tokens and receive public ERC-20 back.
          </p>
        </div>
        <img
          className="app-illustrated-hero__image"
          src="/illustrations/confidrop-shield-unshield-token.webp"
          alt=""
          aria-hidden="true"
        />
      </section>

      <WalletGate>
        <SepoliaGate>
          {wrongChain ? (
            <Card className="mt-8 text-center text-sm">Switch to Sepolia to unshield tokens.</Card>
          ) : (
            <>
              <SwapFlowCard
                className="mt-8"
                dividerIcon={<ShieldOff className="h-5 w-5" />}
                top={
                  <SwapFlowPanel
                    label="Confidential token"
                    amount={
                      <Input
                        className="w-full min-w-0 border-0 bg-transparent p-0 text-4xl font-light shadow-none focus:ring-0"
                        inputMode="decimal"
                        placeholder="0"
                        value={amount}
                        disabled={flowBusy || readyToFinalize}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    }
                    tokenPicker={
                      <TokenPicker
                        pairs={pairs}
                        value={selected}
                        mode="confidential"
                        onChange={(p) => setParams({ [PAIR_QUERY_KEY]: p.confidential })}
                      />
                    }
                    footer={
                      decryptingBalance || balanceDecryptBusy ? (
                        <span className="inline-flex flex-wrap items-center gap-2 text-sm text-[var(--color-text-secondary)]">
                          <span>Balance:</span>
                          <DecryptingIndicator label="Decrypting" size="md" />
                        </span>
                      ) : !revealed ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={isAllowing}
                          loadingText="Decrypting…"
                          onClick={() => void onReveal()}
                        >
                          Decrypt balance to use MAX
                        </Button>
                      ) : (
                        <>
                          Balance:{' '}
                          {confBal !== undefined
                            ? `${formatBalanceDisplay(confBal as bigint, dec)} ${shieldedLabel(selected!)}`
                            : '0.0'}
                          {maxConf ? (
                            <button
                              type="button"
                              className="ml-2 cursor-pointer font-semibold text-[var(--color-primary)] disabled:cursor-not-allowed"
                              disabled={flowBusy || readyToFinalize}
                              onClick={() => setAmount(maxConf)}
                            >
                              MAX
                            </button>
                          ) : null}
                        </>
                      )
                    }
                  />
                }
                bottom={
                  <SwapFlowPanel
                    label="Public token received"
                    amount={
                      <span className="block text-4xl font-light tabular-nums text-[var(--color-text-tertiary)]">
                        {amount || '0.0'}
                      </span>
                    }
                    tokenPicker={
                      <TokenPicker
                        pairs={pairs}
                        value={selected}
                        mode="underlying"
                        onChange={(p) => setParams({ [PAIR_QUERY_KEY]: p.confidential })}
                      />
                    }
                  />
                }
              />

              <Button
                className="mt-6 w-full"
                variant="primary"
                disabled={primaryDisabled}
                loading={flowBusy}
                loadingText={primaryButtonLabel}
                onClick={() => onPrimaryAction()}
              >
                {!flowBusy ? primaryButtonLabel : null}
              </Button>

              {readyToFinalize ? (
                <p className="mt-2 text-center text-xs text-[var(--color-text-tertiary)]">
                  Decryption proof is ready. Click Finalize unwrap to claim public tokens (wallet prompt).
                </p>
              ) : null}

              <div className="mt-10 flex justify-center">
                <div className="grid w-full max-w-3xl grid-cols-1 gap-4 sm:grid-cols-3">
                  <StepCard
                    step={1}
                    title="Encrypt & burn"
                    subtitle="Proof + burn confidential tokens"
                    done={stepProgress.unwrap}
                    active={activeStep === 'unwrap'}
                  />
                  <StepCard
                    step={2}
                    title="Decrypt"
                    subtitle="Fetch burnt amount proof"
                    done={stepProgress.decrypt}
                    active={activeStep === 'decrypt'}
                  />
                  <StepCard
                    step={3}
                    title="Finalize"
                    subtitle="Claim ERC-20 tokens"
                    done={stepProgress.finalize}
                    active={activeStep === 'finalize' || (readyToFinalize && !finalizing)}
                  />
                </div>
              </div>
            </>
          )}
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
