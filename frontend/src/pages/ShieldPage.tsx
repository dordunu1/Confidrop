import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { erc20Abi, parseUnits, zeroAddress } from 'viem';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { useRefreshBalances } from '@/hooks/useRefreshBalances';
import { useAccount, useChainId, usePublicClient, useReadContract } from 'wagmi';
import {
  useApproveUnderlying,
  useShield,
  useUnderlyingAllowance,
  useWrapperDiscovery,
} from '@zama-fhe/react-sdk';
import toast from 'react-hot-toast';
import { Shield } from 'lucide-react';
import { useMergedRegistryPairs } from '@/hooks/useMergedRegistryPairs';
import { SEPOLIA_CHAIN_ID } from '@/lib/chains';
import { PAIR_QUERY_KEY, pairFromQuery } from '@/lib/pairSelection';
import { shieldedLabel, unshieldedLabel } from '@/lib/tokenLabels';
import { zamaHumanizeError } from '@/lib/zamaHumanizeError';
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

export function ShieldPage() {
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
  const [approveDone, setApproveDone] = useState(false);

  const confAddr = selected?.confidential;
  const underlyingAddr = selected?.underlying;

  const { data: wrapperFromRegistry } = useWrapperDiscovery({
    tokenAddress: confAddr ?? zeroAddress,
    erc20Address: underlyingAddr,
  });

  const zamaConfig = useMemo(() => {
    if (!confAddr) return null;
    const w = wrapperFromRegistry;
    if (w != null && w !== zeroAddress && w !== confAddr) {
      return { tokenAddress: confAddr, wrapperAddress: w };
    }
    return { tokenAddress: confAddr };
  }, [confAddr, wrapperFromRegistry]);

  const wrapperForAllowance =
    wrapperFromRegistry != null && wrapperFromRegistry !== zeroAddress
      ? wrapperFromRegistry
      : confAddr!;

  const { data: decimals = 18 } = useReadContract({
    address: underlyingAddr,
    abi: erc20Abi,
    functionName: 'decimals',
    chainId,
    query: { enabled: Boolean(underlyingAddr) },
  });

  const { data: underlyingBal, refetch: refetchUnderlyingBal } = useReadContract({
    address: underlyingAddr,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId,
    query: { enabled: Boolean(isConnected && address && underlyingAddr) },
  });
  const { refresh, waitForTxAndRefresh } = useRefreshBalances();

  const { data: underlyingAllowance, refetch: refetchAllowance } = useUnderlyingAllowance(
    { tokenAddress: confAddr!, wrapperAddress: wrapperForAllowance },
    { enabled: Boolean(isConnected && confAddr && zamaConfig) },
  );

  const { mutateAsync: approveUnderlying, isPending: approving } = useApproveUnderlying(
    zamaConfig ?? { tokenAddress: zeroAddress },
  );
  const { mutateAsync: shield, isPending: shielding } = useShield(
    zamaConfig ?? { tokenAddress: zeroAddress },
  );

  const dec = Number(decimals);
  const parsedAmount = useMemo(() => {
    try {
      if (!amount.trim()) return null;
      return parseUnits(amount.trim(), dec);
    } catch {
      return null;
    }
  }, [amount, dec]);

  useEffect(() => {
    setAmount('');
    setApproveDone(false);
  }, [confAddr, chainId]);

  useEffect(() => {
    if (!parsedAmount || parsedAmount === 0n) {
      setApproveDone(false);
      return;
    }
    setApproveDone((underlyingAllowance ?? 0n) >= parsedAmount);
  }, [underlyingAllowance, parsedAmount]);

  const insufficientBalance = useMemo(() => {
    if (!parsedAmount || parsedAmount <= 0n) return false;
    if (underlyingBal === undefined) return false;
    return parsedAmount > underlyingBal;
  }, [parsedAmount, underlyingBal]);

  const wrongChain = isConnected && chainId !== SEPOLIA_CHAIN_ID;

  const onApprove = async () => {
    if (!parsedAmount || !publicClient || !zamaConfig) return;
    if (insufficientBalance) {
      toast.error('Insufficient balance for this amount.');
      return;
    }
    try {
      toast.loading('Approve in wallet…', { id: 'approve' });
      const res = await approveUnderlying({ amount: parsedAmount });
      const txHash = (res as { txHash?: `0x${string}` }).txHash;
      if (txHash) await waitForTxAndRefresh(publicClient, txHash);
      else await refresh();
      for (let i = 0; i < 30; i++) {
        const { data: next } = await refetchAllowance();
        if ((next ?? 0n) >= parsedAmount) {
          setApproveDone(true);
          toast.success('Approval complete', { id: 'approve' });
          return;
        }
        await new Promise((r) => setTimeout(r, 250));
      }
      throw new Error('Allowance not updated yet — try again.');
    } catch (e) {
      toast.error(zamaHumanizeError(e), { id: 'approve' });
    }
  };

  const onShield = async () => {
    if (!parsedAmount || !zamaConfig) return;
    if (insufficientBalance) {
      toast.error('Insufficient balance for this amount.');
      return;
    }
    try {
      toast.loading('Confirm shield…', { id: 'shield' });
      await shield({ amount: parsedAmount, approvalStrategy: 'skip' });
      await refresh();
      void refetchUnderlyingBal();
      toast.success(`Shielded → ${selected ? shieldedLabel(selected) : 'token'}`, { id: 'shield' });
      setAmount('');
    } catch (e) {
      toast.error(zamaHumanizeError(e), { id: 'shield' });
    }
  };

  const shieldedPreview =
    parsedAmount && selected ? formatBalanceDisplay(parsedAmount, dec) : '0.0';

  return (
    <div className={FLOW_PAGE_CLASS}>
      <section className="hero-gradient app-illustrated-hero app-illustrated-hero--shield">
        <div className="app-illustrated-hero__copy">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Token privacy
          </p>
          <h1 className="mt-2 text-3xl font-semibold">Shield tokens</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Wrap public ERC-20 tokens into confidential ERC-7984 tokens before airdrop or disperse.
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
            <Card className="mt-8 text-center text-sm">Switch to Sepolia to shield tokens.</Card>
          ) : (
            <>
              <SwapFlowCard
                className="mt-8"
                dividerIcon={<Shield className="h-5 w-5" />}
                top={
                  <SwapFlowPanel
                    label="Token to shield"
                    amount={
                      <Input
                        className="w-full min-w-0 border-0 bg-transparent p-0 text-4xl font-light shadow-none focus:ring-0"
                        inputMode="decimal"
                        placeholder="0"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    }
                    tokenPicker={
                      <TokenPicker
                        pairs={pairs}
                        value={selected}
                        mode="underlying"
                        placeholder="Select token"
                        onChange={(p) => setParams({ [PAIR_QUERY_KEY]: p.confidential })}
                      />
                    }
                    footer={
                      selected ? (
                        <>
                          Available:{' '}
                          {underlyingBal !== undefined
                            ? formatBalanceDisplay(underlyingBal, dec)
                            : isConnected
                              ? '…'
                              : '—'}{' '}
                          {unshieldedLabel(selected).replace(/\s*\(.*\)$/, '')}
                        </>
                      ) : undefined
                    }
                  />
                }
                bottom={
                  <SwapFlowPanel
                    label="Token shielded"
                    amount={
                      <span className="block text-4xl font-light tabular-nums text-[var(--color-text-tertiary)]">
                        {shieldedPreview}
                      </span>
                    }
                    tokenPicker={
                      <TokenPicker
                        pairs={pairs}
                        value={selected}
                        mode="confidential"
                        placeholder="Select token"
                        onChange={(p) => setParams({ [PAIR_QUERY_KEY]: p.confidential })}
                      />
                    }
                  />
                }
              />

              <Button
                className="mt-6 w-full"
                disabled={
                  !selected || !parsedAmount || shielding || approving || insufficientBalance
                }
                loading={shielding}
                onClick={() => (approveDone ? void onShield() : void onApprove())}
              >
                {!selected
                  ? 'Select a token'
                  : !parsedAmount
                    ? 'Enter an amount'
                    : insufficientBalance
                      ? 'Insufficient balance'
                      : approveDone
                        ? 'Shield tokens'
                        : 'Approve tokens'}
              </Button>

              <div className="mt-10 flex justify-center">
                <div className="grid w-full max-w-xl grid-cols-2 gap-4">
                  <StepCard
                    step={1}
                    title="Approve tokens"
                    subtitle="Allow wrapper to spend"
                    done={approveDone}
                    active={!approveDone && Boolean(parsedAmount)}
                  />
                  <StepCard
                    step={2}
                    title="Shield tokens"
                    subtitle="Wrap into confidential"
                    done={false}
                    active={approveDone}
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
