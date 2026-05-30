import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { RegistryPairRow } from '@/lib/registryConfig';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { shieldedLabel } from '@/lib/tokenLabels';
import { PAIR_QUERY_KEY } from '@/lib/pairSelection';
import { Button } from '@/components/ui/Button';

type Props = {
  pair: RegistryPairRow | null;
  className?: string;
  isConnected: boolean;
  revealed: boolean;
  isBusy: boolean;
  balanceText: string;
  onToggleDecrypt: () => void;
  hint?: string;
};

export function ConfidentialBalanceCard({
  pair,
  className,
  isConnected,
  revealed,
  isBusy,
  balanceText,
  onToggleDecrypt,
  hint = 'Decrypt to see how much you can send before confirming a transaction.',
}: Props) {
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
        <p className="mt-1 text-xs text-[var(--color-text-tertiary)]">{hint}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          loading={isBusy}
          loadingText="Decrypting…"
          disabled={!isConnected || !pair.confidential}
          onClick={onToggleDecrypt}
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

export function formatConfidentialBalanceDisplay(
  isConnected: boolean,
  confAddr: string | undefined,
  revealed: boolean,
  isBusy: boolean,
  decryptedBalance: bigint | undefined,
): string {
  if (!isConnected || !confAddr) return '—';
  if (!revealed) return '•••••';
  if (isBusy) return '…';
  if (decryptedBalance !== undefined) {
    return formatBalanceDisplay(decryptedBalance, CONFIDENTIAL_DECIMALS);
  }
  return '0.0';
}

export function useBalanceDisplayText(
  isConnected: boolean,
  confAddr: string | undefined,
  revealed: boolean,
  isBusy: boolean,
  decryptedBalance: bigint | undefined,
): string {
  return useMemo(
    () => formatConfidentialBalanceDisplay(isConnected, confAddr, revealed, isBusy, decryptedBalance),
    [isConnected, confAddr, revealed, isBusy, decryptedBalance],
  );
}
