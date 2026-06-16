import { useState } from 'react';
import toast from 'react-hot-toast';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import { formatBalanceDisplay } from '@/lib/formatBalance';

type Props = {
  maskedLabel: string;
  amount?: bigint;
  tokenSymbol?: string;
  canReveal?: boolean;
};

function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function AdminPrivateAmountCell({
  maskedLabel,
  amount,
  tokenSymbol,
  canReveal = true,
}: Props) {
  const [revealed, setRevealed] = useState(false);

  if (revealed && amount != null) {
    return (
      <span className="admin-history-amount font-medium tabular-nums">
        {formatBalanceDisplay(amount, CONFIDENTIAL_DECIMALS)}
        {tokenSymbol ? ` ${tokenSymbol}` : ''}
      </span>
    );
  }

  return (
    <span className="admin-history-amount-row">
      {canReveal ? (
        <button
          type="button"
          className="admin-history-reveal-btn"
          aria-label="Reveal total sent"
          title="Reveal total sent"
          onClick={() => {
            if (amount == null) {
              toast.error('Amount was not indexed for this activity yet.');
              return;
            }
            setRevealed(true);
          }}
        >
          <EyeIcon />
        </button>
      ) : null}
      <span className="admin-history-amount admin-history-amount--private">{maskedLabel}</span>
      {tokenSymbol ? (
        <span className="admin-history-amount admin-history-amount--symbol">{tokenSymbol}</span>
      ) : null}
    </span>
  );
}
