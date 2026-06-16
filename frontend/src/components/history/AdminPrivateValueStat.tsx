import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  computeEntryUsdValue,
  computePrivateValueUsd,
  formatTokenAmountLine,
  formatUsdTotal,
  type PrivateValueUsdResult,
} from '@/lib/adminPrivateValueUsd';

type Props = {
  maskedLabel: string;
  privateValueBySymbol: Record<string, bigint>;
};

type ViewStep = { kind: 'usd' } | { kind: 'token'; index: number };

function buildViewSteps(entryCount: number): ViewStep[] {
  if (entryCount === 0) return [{ kind: 'usd' }];
  const steps: ViewStep[] = [{ kind: 'usd' }];
  for (let index = 0; index < entryCount; index += 1) {
    steps.push({ kind: 'token', index });
  }
  return steps;
}

function EyeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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

function ChevronUpIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m6 14 6-6 6 6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m6 10 6 6 6-6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MiniSparkline({ prices }: { prices: number[] }) {
  if (prices.length < 2) return null;

  const width = 52;
  const height = 20;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const points = prices
    .map((price, index) => {
      const x = (index / (prices.length - 1)) * width;
      const y = height - ((price - min) / range) * (height - 2) - 1;
      return `${x},${y}`;
    })
    .join(' ');

  const rising = prices[prices.length - 1]! >= prices[0]!;

  return (
    <svg
      className="admin-history-sparkline"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      <polyline
        points={points}
        fill="none"
        stroke={rising ? 'var(--color-success)' : 'var(--color-error)'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AdminPrivateValueStat({ maskedLabel, privateValueBySymbol }: Props) {
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pricing, setPricing] = useState<PrivateValueUsdResult | null>(null);
  const [viewIndex, setViewIndex] = useState(0);

  const hasIndexedTotals = useMemo(
    () => Object.values(privateValueBySymbol).some((amount) => amount > 0n),
    [privateValueBySymbol],
  );

  const viewSteps = useMemo(
    () => buildViewSteps(pricing?.entries.length ?? 0),
    [pricing?.entries.length],
  );
  const currentStep = viewSteps[viewIndex] ?? { kind: 'usd' as const };
  const canCycle = Boolean(pricing && viewSteps.length > 1);

  const loadPricing = async () => {
    if (!hasIndexedTotals || loading) return;
    setLoading(true);
    try {
      const next = await computePrivateValueUsd(privateValueBySymbol);
      if (next.entries.length === 0) {
        toast.error('Amounts were not indexed for these activities yet.');
        return;
      }
      if (next.totalUsd <= 0 && next.missingPriceSymbols.length === next.entries.length) {
        toast.error('Could not resolve USD prices for these tokens.');
        return;
      }
      if (next.missingPriceSymbols.length > 0) {
        toast.error(
          `USD total excludes ${next.missingPriceSymbols.join(', ')} (no CoinGecko price).`,
        );
      }
      setPricing(next);
      setViewIndex(0);
      setRevealed(true);
    } catch {
      toast.error('Could not load USD prices from CoinGecko.');
    } finally {
      setLoading(false);
    }
  };

  const stepView = (delta: number) => {
    if (!canCycle) return;
    setViewIndex((index) => {
      const next = index + delta;
      if (next < 0) return viewSteps.length - 1;
      if (next >= viewSteps.length) return 0;
      return next;
    });
  };

  if (!revealed) {
    return (
      <div className="admin-history-stats__value-slot admin-history-stats__value-slot--masked">
        <button
          type="button"
          className="admin-history-reveal-btn admin-history-stats__reveal-btn"
          aria-label="Reveal total private value"
          title="Reveal total private value"
          disabled={loading}
          onClick={() => void loadPricing()}
        >
          <EyeIcon />
        </button>
        <span className="admin-history-stats__masked-dots tabular-nums">
          {loading ? '…' : maskedLabel}
        </span>
      </div>
    );
  }

  const tokenEntry =
    currentStep.kind === 'token' ? pricing?.entries[currentStep.index] : undefined;
  const tokenUsd =
    tokenEntry && pricing
      ? computeEntryUsdValue(tokenEntry, pricing.pricesUsd)
      : null;
  const tokenSparkline =
    tokenEntry?.coingeckoId && pricing
      ? pricing.sparklines7d[tokenEntry.coingeckoId]
      : undefined;

  return (
    <div className="admin-history-stats__value-slot admin-history-stats__value-slot--revealed">
      <div className="admin-history-stats__value-toolbar">
        <button
          type="button"
          className="admin-history-view-toggle"
          aria-label="Show previous breakdown"
          title="Previous view"
          disabled={!canCycle}
          onClick={() => stepView(-1)}
        >
          <ChevronUpIcon />
        </button>
        <button
          type="button"
          className="admin-history-view-toggle"
          aria-label="Show next breakdown"
          title="Next view"
          disabled={!canCycle}
          onClick={() => stepView(1)}
        >
          <ChevronDownIcon />
        </button>
      </div>

      <div className="admin-history-stats__value-display">
        <span className="admin-history-stats__inline-value tabular-nums">
          {currentStep.kind === 'usd' && pricing ? (
            formatUsdTotal(pricing.totalUsd)
          ) : null}
          {currentStep.kind === 'token' && tokenEntry ? (
            <>
              <span className="admin-history-stats__token-amount">
                {formatTokenAmountLine(tokenEntry.symbol, tokenEntry.amount)}
              </span>
              {tokenUsd != null ? (
                <span className="admin-history-stats__token-usd">{formatUsdTotal(tokenUsd)}</span>
              ) : null}
            </>
          ) : null}
        </span>
        {tokenSparkline && tokenSparkline.length > 1 ? (
          <MiniSparkline prices={tokenSparkline} />
        ) : null}
      </div>
    </div>
  );
}
