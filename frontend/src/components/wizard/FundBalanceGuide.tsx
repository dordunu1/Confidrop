import { Link } from 'react-router-dom';
import type { RegistryPairRow } from '@/lib/registryConfig';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { shieldedLabel } from '@/lib/tokenLabels';
import { PAIR_QUERY_KEY } from '@/lib/pairSelection';
import type { BalanceGateSnapshot } from '@/hooks/useRevealedConfidentialBalance';

export function canFundWithBalance(
  gate: BalanceGateSnapshot,
  requiredAmount: bigint | undefined | null,
): boolean {
  if (!requiredAmount || requiredAmount <= 0n) return false;
  if (!gate.revealed || gate.balance === undefined) return false;
  return gate.balance >= requiredAmount;
}

type Props = {
  gate: BalanceGateSnapshot;
  requiredAmount: bigint | undefined | null;
  pair: RegistryPairRow | null;
  actionLabel?: string;
  className?: string;
  /** Campaign/vault already holds enough — only require decrypt, not wallet ≥ required */
  fundedExternally?: boolean;
  fundedExternallyMessage?: string;
  /** When false, hide the green “balance check passed” banner (e.g. campaign under-funded). */
  proceedAllowed?: boolean;
};

export function FundBalanceGuide({
  gate,
  requiredAmount,
  pair,
  actionLabel = 'continue',
  className,
  fundedExternally = false,
  fundedExternallyMessage,
  proceedAllowed = true,
}: Props) {
  if (!requiredAmount || requiredAmount <= 0n) return null;

  const label = pair ? shieldedLabel(pair) : 'tokens';
  const requiredText = `${formatBalanceDisplay(requiredAmount, CONFIDENTIAL_DECIMALS)} ${label}`;

  if (!gate.revealed || gate.balance === undefined) {
    return (
      <div
        className={`border border-[var(--color-border-light)] bg-[var(--color-surface)] px-4 py-3 text-sm ${className ?? ''}`}
      >
        <p className="font-semibold text-[var(--color-text-primary)]">Decrypt your balance first</p>
        <p className="mt-1 text-[var(--color-text-secondary)]">
          Use <span className="font-medium">Decrypt balance</span> above before you {actionLabel}.
          {fundedExternally
            ? ' This confirms your wallet session before issuing claims.'
            : ` You need to confirm you hold at least ${requiredText}.`}
        </p>
      </div>
    );
  }

  if (fundedExternally) {
    return (
      <div
        className={`border border-[var(--color-success)]/30 bg-[var(--color-success)]/5 px-4 py-3 text-sm ${className ?? ''}`}
      >
        <p className="font-semibold text-[var(--color-text-primary)]">Ready to issue</p>
        <p className="mt-1 text-[var(--color-text-secondary)]">
          {fundedExternallyMessage ??
            `Your campaign is funded for ${requiredText}. You can issue claim authorizations.`}
        </p>
      </div>
    );
  }

  if (gate.balance < requiredAmount) {
    return (
      <div
        className={`border border-[var(--color-error)]/40 bg-[var(--color-error)]/5 px-4 py-3 text-sm ${className ?? ''}`}
      >
        <p className="font-semibold text-[var(--color-text-primary)]">Not enough confidential tokens</p>
        <p className="mt-1 text-[var(--color-text-secondary)]">
          This action needs {requiredText}, but your decrypted balance is{' '}
          {formatBalanceDisplay(gate.balance, CONFIDENTIAL_DECIMALS)} {label}.
        </p>
        <p className="mt-2 text-[var(--color-text-secondary)]">
          Top up by{' '}
          {pair ? (
            <Link
              to={`/shield?${PAIR_QUERY_KEY}=${pair.confidential}`}
              className="font-semibold underline underline-offset-2"
            >
              shielding public tokens
            </Link>
          ) : (
            'shielding public tokens'
          )}{' '}
          or pick a smaller amount, then decrypt again.
        </p>
      </div>
    );
  }

  if (!proceedAllowed) return null;

  return (
    <div
      className={`border border-[var(--color-success)]/30 bg-[var(--color-success)]/5 px-4 py-3 text-sm ${className ?? ''}`}
    >
      <p className="font-semibold text-[var(--color-text-primary)]">Balance check passed</p>
      <p className="mt-1 text-[var(--color-text-secondary)]">
        You have {formatBalanceDisplay(gate.balance, CONFIDENTIAL_DECIMALS)} {label} — enough for{' '}
        {requiredText}.
      </p>
    </div>
  );
}
