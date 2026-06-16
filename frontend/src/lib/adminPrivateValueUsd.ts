import { fetchCoingeckoMarketSnapshots } from '@/lib/coingeckoPrices';
import { resolveCoingeckoId } from '@/lib/tokenCoingeckoRegistry';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import { formatBalanceDisplay } from '@/lib/formatBalance';

export type PrivateValueEntry = {
  symbol: string;
  amount: bigint;
  coingeckoId: string | null;
};

export type PrivateValueUsdResult = {
  entries: PrivateValueEntry[];
  pricesUsd: Record<string, number>;
  sparklines7d: Record<string, number[]>;
  totalUsd: number;
  missingPriceSymbols: string[];
};

export function buildPrivateValueEntries(
  totalsBySymbol: Record<string, bigint>,
): PrivateValueEntry[] {
  return Object.entries(totalsBySymbol)
    .filter(([, amount]) => amount > 0n)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([symbol, amount]) => ({
      symbol,
      amount,
      coingeckoId: resolveCoingeckoId(symbol),
    }));
}

export async function computePrivateValueUsd(
  totalsBySymbol: Record<string, bigint>,
): Promise<PrivateValueUsdResult> {
  const entries = buildPrivateValueEntries(totalsBySymbol);
  const coingeckoIds = entries
    .map((entry) => entry.coingeckoId)
    .filter((id): id is string => Boolean(id));

  const marketSnapshots = await fetchCoingeckoMarketSnapshots(coingeckoIds);
  const pricesUsd: Record<string, number> = {};
  const sparklines7d: Record<string, number[]> = {};

  for (const [id, snapshot] of Object.entries(marketSnapshots)) {
    pricesUsd[id] = snapshot.priceUsd;
    sparklines7d[id] = snapshot.sparkline7d;
  }

  let totalUsd = 0;
  const missingPriceSymbols: string[] = [];

  for (const entry of entries) {
    if (!entry.coingeckoId) {
      missingPriceSymbols.push(entry.symbol);
      continue;
    }
    const priceUsd = pricesUsd[entry.coingeckoId];
    if (priceUsd == null) {
      missingPriceSymbols.push(entry.symbol);
      continue;
    }
    const humanAmount = Number(entry.amount) / 10 ** CONFIDENTIAL_DECIMALS;
    totalUsd += humanAmount * priceUsd;
  }

  return { entries, pricesUsd, sparklines7d, totalUsd, missingPriceSymbols };
}

export function computeEntryUsdValue(
  entry: PrivateValueEntry,
  pricesUsd: Record<string, number>,
): number | null {
  if (!entry.coingeckoId) return null;
  const priceUsd = pricesUsd[entry.coingeckoId];
  if (priceUsd == null) return null;
  const humanAmount = Number(entry.amount) / 10 ** CONFIDENTIAL_DECIMALS;
  return humanAmount * priceUsd;
}

export function formatUsdTotal(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatTokenAmountLine(symbol: string, amount: bigint): string {
  return `${formatBalanceDisplay(amount, CONFIDENTIAL_DECIMALS)} ${symbol}`.trim();
}
