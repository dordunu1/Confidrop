const COINGECKO_SIMPLE_PRICE_URL = 'https://api.coingecko.com/api/v3/simple/price';
const COINGECKO_MARKETS_URL = 'https://api.coingecko.com/api/v3/coins/markets';

const priceCache = new Map<string, { priceUsd: number; fetchedAt: number }>();
const sparklineCache = new Map<string, { prices: number[]; fetchedAt: number }>();
const CACHE_TTL_MS = 60_000;

type SimplePriceResponse = Record<string, { usd?: number }>;

type MarketRow = {
  id: string;
  current_price?: number;
  sparkline_in_7d?: { price?: number[] };
};

export type CoingeckoMarketSnapshot = {
  priceUsd: number;
  sparkline7d: number[];
};

export async function fetchCoingeckoUsdPrices(
  coingeckoIds: string[],
): Promise<Record<string, number>> {
  const uniqueIds = [...new Set(coingeckoIds.filter(Boolean))];
  if (uniqueIds.length === 0) return {};

  const now = Date.now();
  const missing: string[] = [];
  const prices: Record<string, number> = {};

  for (const id of uniqueIds) {
    const cached = priceCache.get(id);
    if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
      prices[id] = cached.priceUsd;
    } else {
      missing.push(id);
    }
  }

  if (missing.length === 0) return prices;

  const params = new URLSearchParams({
    ids: missing.join(','),
    vs_currencies: 'usd',
  });

  const response = await fetch(`${COINGECKO_SIMPLE_PRICE_URL}?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`CoinGecko price request failed (${response.status})`);
  }

  const data = (await response.json()) as SimplePriceResponse;
  for (const id of missing) {
    const priceUsd = data[id]?.usd;
    if (typeof priceUsd === 'number' && Number.isFinite(priceUsd)) {
      prices[id] = priceUsd;
      priceCache.set(id, { priceUsd, fetchedAt: now });
    }
  }

  return prices;
}

export async function fetchCoingeckoMarketSnapshots(
  coingeckoIds: string[],
): Promise<Record<string, CoingeckoMarketSnapshot>> {
  const uniqueIds = [...new Set(coingeckoIds.filter(Boolean))];
  if (uniqueIds.length === 0) return {};

  const now = Date.now();
  const missing: string[] = [];
  const snapshots: Record<string, CoingeckoMarketSnapshot> = {};

  for (const id of uniqueIds) {
    const cachedPrice = priceCache.get(id);
    const cachedSparkline = sparklineCache.get(id);
    if (
      cachedPrice &&
      cachedSparkline &&
      now - cachedPrice.fetchedAt < CACHE_TTL_MS &&
      now - cachedSparkline.fetchedAt < CACHE_TTL_MS
    ) {
      snapshots[id] = {
        priceUsd: cachedPrice.priceUsd,
        sparkline7d: cachedSparkline.prices,
      };
    } else {
      missing.push(id);
    }
  }

  if (missing.length === 0) return snapshots;

  const params = new URLSearchParams({
    vs_currency: 'usd',
    ids: missing.join(','),
    sparkline: 'true',
    per_page: String(Math.min(missing.length, 250)),
  });

  const response = await fetch(`${COINGECKO_MARKETS_URL}?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`CoinGecko market request failed (${response.status})`);
  }

  const rows = (await response.json()) as MarketRow[];
  for (const row of rows) {
    const priceUsd = row.current_price;
    const sparkline7d = row.sparkline_in_7d?.price?.filter(
      (value): value is number => typeof value === 'number' && Number.isFinite(value),
    );
    if (typeof priceUsd !== 'number' || !Number.isFinite(priceUsd)) continue;

    snapshots[row.id] = {
      priceUsd,
      sparkline7d: sparkline7d ?? [],
    };
    priceCache.set(row.id, { priceUsd, fetchedAt: now });
    sparklineCache.set(row.id, { prices: sparkline7d ?? [], fetchedAt: now });
  }

  return snapshots;
}
