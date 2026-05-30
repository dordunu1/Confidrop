import { useEffect, useMemo, useState } from 'react';
import { getAddress, isAddress, zeroAddress } from 'viem';
import { useAccount, useChainId } from 'wagmi';
import { HugeiconsIcon } from '@hugeicons/react';
import { AccessIcon, ArrowRight01Icon } from '@hugeicons/core-free-icons';
import { useAllow, useConfidentialBalance, useIsAllowed } from '@zama-fhe/react-sdk';
import toast from 'react-hot-toast';
import { useMergedRegistryPairs } from '@/hooks/useMergedRegistryPairs';
import { SEPOLIA_CHAIN_ID, chainLabel } from '@/lib/chains';
import { quickPicksForChain } from '@/lib/decryptQuickPicks';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { humanizeError } from '@/lib/humanizeError';
import { shieldedLabel } from '@/lib/tokenLabels';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { FLOW_PAGE_CLASS } from '@/lib/pageLayout';
import { iconSlugForPair } from '@/lib/tokenIcons';
import { SepoliaGate } from '@/components/wizard/SepoliaGate';
import { WalletGate } from '@/components/wizard/WalletGate';

export function DecryptPage() {
  const { isConnected, address: walletAddress } = useAccount();
  const chainId = useChainId();
  const { pairs } = useMergedRegistryPairs();

  const [addressInput, setAddressInput] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [balanceRequested, setBalanceRequested] = useState(false);
  const [balanceNote, setBalanceNote] = useState<string | null>(null);

  const quickPicks = useMemo(() => quickPicksForChain(chainId), [chainId]);

  const tokenAddress = useMemo(() => {
    const raw = addressInput.trim();
    if (!raw || !isAddress(raw)) return null;
    return getAddress(raw);
  }, [addressInput]);

  const { data: allowedRaw, isLoading: allowCheckLoading } = useIsAllowed({
    contractAddresses: [tokenAddress ?? zeroAddress],
  });
  const allowed = tokenAddress ? allowedRaw : false;
  const { mutateAsync: allow, isPending: isAllowing } = useAllow();
  const {
    data: decryptedBalance,
    isLoading: confLoading,
    error: confError,
  } = useConfidentialBalance(
    { tokenAddress: tokenAddress ?? zeroAddress },
    { enabled: balanceRequested && Boolean(tokenAddress) && isConnected },
  );

  const knownPair = useMemo(
    () =>
      tokenAddress
        ? pairs.find((p) => p.confidential.toLowerCase() === tokenAddress.toLowerCase())
        : undefined,
    [pairs, tokenAddress],
  );

  useEffect(() => {
    setRevealed(false);
    setBalanceRequested(false);
    setBalanceNote(null);
  }, [chainId, tokenAddress]);

  useEffect(() => {
    if (!balanceRequested || confLoading) return;
    if (confError) {
      toast.error(humanizeError(confError));
      setRevealed(false);
      setBalanceRequested(false);
      return;
    }
    if (decryptedBalance !== undefined) {
      setBalanceNote(
        decryptedBalance === 0n ? 'Balance is zero for this wallet on this token.' : null,
      );
      setRevealed(true);
    }
  }, [balanceRequested, confLoading, confError, decryptedBalance]);

  const wrongChain = isConnected && chainId !== SEPOLIA_CHAIN_ID;
  const addressInvalid = addressInput.trim().length > 0 && !tokenAddress;

  const onDecrypt = async () => {
    if (!tokenAddress || !walletAddress || allowCheckLoading) return;
    setBalanceNote(null);
    try {
      if (allowed !== true) {
        await allow([tokenAddress]);
      }
      setBalanceRequested(true);
    } catch (e) {
      toast.error(humanizeError(e));
      setRevealed(false);
      setBalanceRequested(false);
    }
  };

  const isBusy = isAllowing || confLoading;

  const applyPick = (addr: `0x${string}`) => {
    setAddressInput(addr);
    setRevealed(false);
    setBalanceRequested(false);
    setBalanceNote(null);
  };

  const balanceText = (() => {
    if (!isConnected || !tokenAddress) return '—';
    if (!revealed) return '•••••';
    if (isBusy) return '…';
    if (decryptedBalance !== undefined) {
      return formatBalanceDisplay(decryptedBalance, CONFIDENTIAL_DECIMALS);
    }
    return '0.0';
  })();

  const displayName = knownPair
    ? shieldedLabel(knownPair)
    : tokenAddress
      ? `${tokenAddress.slice(0, 6)}…${tokenAddress.slice(-4)}`
      : null;

  return (
    <div className={FLOW_PAGE_CLASS}>
      <section className="hero-gradient p-6 sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
          EIP-712 user decryption
        </p>
        <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Decrypt confidential balance</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Sign once to reveal your ERC-7984 balance on Sepolia. Use this before funding an airdrop or
          disperse so you know how many confidential tokens you have.
          {isConnected ? (
            <>
              {' '}
              <span className="font-medium text-[var(--color-text-primary)]">
                Active network: {chainLabel(chainId)}.
              </span>
            </>
          ) : null}
        </p>
      </section>

      <WalletGate>
        <SepoliaGate>
          {wrongChain ? (
            <article className="landing-feature-card mt-6 text-center text-sm">
              Switch to Sepolia to decrypt balances.
            </article>
          ) : (
            <article className="landing-feature-card mt-6 space-y-5">
              <div className="flex items-start gap-3">
                <HugeiconsIcon
                  icon={AccessIcon}
                  size={28}
                  className="shrink-0 text-[var(--color-primary)]"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold">Token address</h2>
                  <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                    Network:{' '}
                    <span className="font-medium text-[var(--color-text-primary)]">
                      {chainLabel(chainId)}
                    </span>
                  </p>
                </div>
              </div>

              {quickPicks.length > 0 ? (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                    Quick pick
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {quickPicks.map((pick) => {
                      const active =
                        tokenAddress?.toLowerCase() === pick.address.toLowerCase();
                      return (
                        <button
                          key={pick.address}
                          type="button"
                          className={cn(
                            'flex items-start gap-2.5 border px-3 py-2 text-left text-sm transition-colors',
                            active
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/15 font-semibold'
                              : 'border-[var(--color-border-light)] bg-[var(--color-bg-light)] hover:border-[var(--color-primary)]/50',
                          )}
                          onClick={() => applyPick(pick.address)}
                        >
                          <TokenAvatar
                            label={pick.label}
                            shielded
                            iconSlug={pick.iconSlug}
                            size="sm"
                          />
                          <span className="min-w-0">
                            <span className="block text-[var(--color-text-primary)]">{pick.label}</span>
                            {pick.hint ? (
                              <span className="mt-0.5 block text-[10px] font-normal text-[var(--color-text-tertiary)]">
                                {pick.hint}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <Input
                label="Confidential token (ERC-7984)"
                placeholder="0x…"
                value={addressInput}
                onChange={(e) => {
                  setAddressInput(e.target.value);
                  setRevealed(false);
                  setBalanceRequested(false);
                  setBalanceNote(null);
                }}
              />
              {addressInvalid ? (
                <p className="text-xs text-[var(--color-error)]">Enter a valid contract address.</p>
              ) : null}

              {tokenAddress ? (
                <div className="glass-card flex items-start gap-3 px-4 py-3 text-sm">
                  {knownPair ? (
                    <TokenAvatar
                      label={displayName ?? knownPair.symbol}
                      shielded
                      iconSlug={iconSlugForPair(knownPair)}
                      size="md"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    {displayName ? (
                      <p className="font-medium text-[var(--color-text-primary)]">{displayName}</p>
                    ) : null}
                    <p
                      className={cn(
                        'break-all font-mono text-xs text-[var(--color-text-tertiary)]',
                        displayName ? 'mt-1' : '',
                      )}
                    >
                      {tokenAddress}
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="hero-gradient flex flex-wrap items-center justify-between gap-4 px-5 py-5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {knownPair ? (
                      <TokenAvatar
                        label={displayName ?? knownPair.symbol}
                        shielded
                        iconSlug={iconSlugForPair(knownPair)}
                        size="sm"
                      />
                    ) : null}
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                      Your balance
                      {displayName ? (
                        <span className="ml-1 normal-case text-[var(--color-text-primary)]">
                          · {displayName}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <p className="mt-1 text-3xl font-light tabular-nums text-[var(--color-text-primary)]">
                    {balanceText}
                  </p>
                  {balanceNote && revealed ? (
                    <p className="mt-1 text-xs text-[var(--color-text-tertiary)]">{balanceNote}</p>
                  ) : null}
                </div>
                <Button
                  variant="secondary"
                  className="min-w-[9.5rem]"
                  loading={isBusy}
                  loadingText="Decrypting…"
                  disabled={!tokenAddress || isBusy}
                  onClick={() => {
                    if (revealed) {
                      setRevealed(false);
                      setBalanceRequested(false);
                      setBalanceNote(null);
                    } else {
                      void onDecrypt();
                    }
                  }}
                >
                  {!isBusy ? (
                    <span className="inline-flex items-center gap-2">
                      {revealed ? 'Hide balance' : 'Decrypt balance'}
                      {!revealed && tokenAddress ? (
                        <HugeiconsIcon icon={ArrowRight01Icon} size={18} className="shrink-0" />
                      ) : null}
                    </span>
                  ) : null}
                </Button>
              </div>
            </article>
          )}
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
