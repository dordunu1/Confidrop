import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { zeroAddress } from 'viem';
import { useAccount } from 'wagmi';
import toast from 'react-hot-toast';
import { useAllow, useConfidentialBalance, useIsAllowed } from '@zama-fhe/react-sdk';
import type { RegistryPairRow } from '@/lib/registryConfig';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { humanizeError } from '@/lib/humanizeError';
import { shieldedLabel } from '@/lib/tokenLabels';
import { PAIR_QUERY_KEY } from '@/lib/pairSelection';
import { Button } from '@/components/ui/Button';

type Props = {
  pair: RegistryPairRow | null;
  className?: string;
};

/** Inline decrypt chip for wizard pages — EIP-712 user decryption of confidential balance. */
export function ConfidentialBalanceCard({ pair, className }: Props) {
  const { isConnected, address } = useAccount();
  const confAddr = pair?.confidential;

  const [revealed, setRevealed] = useState(false);
  const [balanceRequested, setBalanceRequested] = useState(false);

  const { data: allowedRaw, isLoading: allowCheckLoading } = useIsAllowed({
    contractAddresses: [confAddr ?? zeroAddress],
  });
  const allowed = confAddr ? allowedRaw : false;
  const { mutateAsync: allow, isPending: isAllowing } = useAllow();
  const {
    data: decryptedBalance,
    isLoading: confLoading,
    error: confError,
  } = useConfidentialBalance(
    { tokenAddress: confAddr ?? zeroAddress },
    { enabled: balanceRequested && Boolean(confAddr) && isConnected },
  );

  useEffect(() => {
    setRevealed(false);
    setBalanceRequested(false);
  }, [confAddr]);

  useEffect(() => {
    if (!balanceRequested || confLoading) return;
    if (confError) {
      toast.error(humanizeError(confError));
      setRevealed(false);
      setBalanceRequested(false);
      return;
    }
    if (decryptedBalance !== undefined) {
      setRevealed(true);
    }
  }, [balanceRequested, confLoading, confError, decryptedBalance]);

  const isBusy = isAllowing || confLoading;

  const onDecrypt = async () => {
    if (!confAddr || !address || allowCheckLoading) return;
    try {
      if (allowed !== true) {
        await allow([confAddr]);
      }
      setBalanceRequested(true);
    } catch (e) {
      toast.error(humanizeError(e));
      setRevealed(false);
      setBalanceRequested(false);
    }
  };

  const balanceText = useMemo(() => {
    if (!isConnected || !confAddr) return '—';
    if (!revealed) return '•••••';
    if (isBusy) return '…';
    if (decryptedBalance !== undefined) {
      return formatBalanceDisplay(decryptedBalance, CONFIDENTIAL_DECIMALS);
    }
    return '0.0';
  }, [isConnected, confAddr, revealed, isBusy, decryptedBalance]);

  if (!pair) return null;

  const label = shieldedLabel(pair);

  return (
    <div
      className={`glass-card flex flex-wrap items-center justify-between gap-4 border border-dashed border-[var(--color-border-light)] px-4 py-4 ${className ?? ''}`}
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
          Confidential balance
        </p>
        <p className="mt-1 text-2xl font-light tabular-nums text-[var(--color-text-primary)]">
          {balanceText}{' '}
          <span className="text-sm font-medium text-[var(--color-text-secondary)]">{label}</span>
        </p>
        <p className="mt-1 text-xs text-[var(--color-text-tertiary)]">
          Decrypt to see how much you can fund before creating a campaign.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          loading={isBusy}
          loadingText="Decrypting…"
          disabled={!isConnected || !confAddr}
          onClick={() => {
            if (revealed) {
              setRevealed(false);
              setBalanceRequested(false);
            } else {
              void onDecrypt();
            }
          }}
        >
          {revealed ? 'Hide balance' : 'Decrypt balance'}
        </Button>
        <Link
          to={`/shield?${PAIR_QUERY_KEY}=${pair.confidential}`}
          className="inline-flex items-center border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-2 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-light)]"
        >
          Shield public tokens →
        </Link>
      </div>
    </div>
  );
}
