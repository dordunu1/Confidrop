import type { ReactNode } from 'react';
import type { Address } from 'viem';
import { Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { shortenAddress } from '@/lib/utils';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';

const CONFIDENTIAL_AMOUNT_MASK = '••••••';

type CheckTone = 'pending' | 'pass' | 'fail';

function CompactCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border border-[var(--color-border-light)] bg-[var(--color-surface)] px-2.5 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
        {label}
      </p>
      <div className="mt-0.5 min-w-0 text-xs font-medium leading-snug text-[var(--color-text-primary)]">
        {children}
      </div>
    </div>
  );
}

function CheckCell({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: CheckTone;
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-1 border border-[var(--color-border-light)] bg-[var(--color-surface)] px-2.5 py-2',
        tone === 'fail' && 'border-[var(--color-error)]/40',
      )}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
        {label}
      </p>
      <div className="flex items-center gap-1.5">
        {tone === 'pending' ? (
          <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[var(--color-text-tertiary)]" aria-hidden />
        ) : tone === 'fail' ? (
          <X className="h-3 w-3 shrink-0 text-[var(--color-error)]" strokeWidth={2.5} aria-hidden />
        ) : null}
        <span
          className={cn(
            'truncate text-xs font-semibold',
            tone === 'fail' ? 'text-[var(--color-error)]' : 'text-[var(--color-text-primary)]',
          )}
        >
          {value}
        </span>
      </div>
    </div>
  );
}

function checkTone(value: boolean | null | undefined, invert = false): CheckTone {
  if (value == null) return 'pending';
  const ok = invert ? !value : value;
  return ok ? 'pass' : 'fail';
}

export function ClaimAllocationSummary({
  airdropAddress,
  recipient,
  allocationLabel,
  tokenSymbol,
  tokenLoading,
  claimWindowLabel,
  windowActive,
  sigValid,
  alreadyClaimed,
  isClaimedOnChain,
  walletMatches,
  address,
}: {
  airdropAddress: Address;
  recipient: Address;
  allocationLabel?: ReactNode;
  tokenSymbol?: string;
  tokenLoading?: boolean;
  claimWindowLabel: string;
  windowActive?: boolean | null;
  sigValid?: boolean | null;
  alreadyClaimed?: boolean | null;
  isClaimedOnChain: boolean;
  walletMatches: boolean;
  address?: Address;
}) {
  const windowTone = checkTone(windowActive);
  const authTone = isClaimedOnChain ? 'pass' : checkTone(sigValid);
  const statusTone = isClaimedOnChain
    ? 'pass'
    : checkTone(alreadyClaimed, true);

  const authLabel = isClaimedOnChain
    ? 'Claimed'
    : sigValid == null
      ? 'Checking…'
      : sigValid
        ? 'Valid'
        : 'Invalid';

  const statusLabel = isClaimedOnChain
    ? 'Claimed'
    : alreadyClaimed == null
      ? 'Checking…'
      : alreadyClaimed
        ? 'Claimed'
        : 'Available';

  return (
    <div className="border border-[var(--color-border-light)] bg-[var(--color-bg-white)] p-3 sm:p-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <CompactCell label="Campaign">{shortenAddress(airdropAddress, 8, 6)}</CompactCell>
        <CompactCell label="Recipient">{shortenAddress(recipient, 8, 6)}</CompactCell>
        <CompactCell label="Allocation">
          {isClaimedOnChain ? (
            <span className="text-[var(--color-text-secondary)]">Already claimed</span>
          ) : allocationLabel ?? (
            <span
              className="font-semibold tracking-widest text-[var(--color-text-tertiary)]"
              aria-label="Encrypted allocation"
            >
              {CONFIDENTIAL_AMOUNT_MASK}
            </span>
          )}
        </CompactCell>
        {tokenLoading ? (
          <CompactCell label="Token">
            <span className="inline-flex items-center gap-1.5 text-[var(--color-text-secondary)]">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              Loading…
            </span>
          </CompactCell>
        ) : tokenSymbol ? (
          <CompactCell label="Token">
            <span className="inline-flex items-center gap-1.5">
              <TokenAvatar
                label={tokenSymbol}
                shielded
                iconSlug={iconSlugFromSymbol(tokenSymbol)}
                size="sm"
              />
              <span>{tokenSymbol}</span>
            </span>
          </CompactCell>
        ) : (
          <CompactCell label="Token">
            <span className="text-[var(--color-text-tertiary)]">—</span>
          </CompactCell>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--color-border-light)] pt-3 sm:grid-cols-3">
        <CheckCell label="Claim window" value={claimWindowLabel} tone={windowTone} />
        {isClaimedOnChain ? (
          <CheckCell label="Claim status" value="Claimed" tone="pass" />
        ) : (
          <>
            <CheckCell label="Authorization" value={authLabel} tone={authTone} />
            <CheckCell label="Claim status" value={statusLabel} tone={statusTone} />
          </>
        )}
      </div>

      {!walletMatches && address ? (
        <p className="mt-3 text-xs text-[var(--color-error)]">
          This allocation belongs to a different wallet. Connect {shortenAddress(recipient)} to continue.
        </p>
      ) : !isClaimedOnChain && sigValid === false && walletMatches ? (
        <p className="mt-3 text-xs text-[var(--color-error)]">
          This allocation could not be validated. It may be expired or no longer valid.
        </p>
      ) : isClaimedOnChain ? (
        <p className="mt-3 text-xs text-[var(--color-text-secondary)]">
          Tokens were already sent to this wallet. Check your balance on the Decrypt page if needed.
        </p>
      ) : null}
    </div>
  );
}
