/**
 * CoinGecko coin ids for confidential token symbols.
 * Sepolia / mock tickers (e.g. cBRONMock) resolve to the same mainnet CoinGecko
 * ids so USD totals use live mainnet prices.
 *
 * @see https://www.coingecko.com/en/coins/bron
 * @see https://www.coingecko.com/en/coins/tokenised-gbp
 * @see https://www.coingecko.com/en/coins/zama
 */
const COINGECKO_ID_BY_SYMBOL: Record<string, string> = {
  cUSDC: 'usd-coin',
  cUSDT: 'tether',
  cZAMA: 'zama',
  cWETH: 'weth',
  cBRON: 'bron',
  ctGBP: 'tokenised-gbp',
  cXAUt: 'tether-gold',
  // Sepolia mock tickers — same mainnet CoinGecko ids
  cUSDCMock: 'usd-coin',
  cUSDTMock: 'tether',
  cBRONMock: 'bron',
  cZAMAMock: 'zama',
  ctGBPMock: 'tokenised-gbp',
};

export function resolveCoingeckoId(symbol: string): string | null {
  const trimmed = symbol.trim();
  if (!trimmed) return null;

  if (COINGECKO_ID_BY_SYMBOL[trimmed]) {
    return COINGECKO_ID_BY_SYMBOL[trimmed];
  }

  const withoutMock = trimmed.replace(/Mock$/i, '');
  if (withoutMock !== trimmed && COINGECKO_ID_BY_SYMBOL[withoutMock]) {
    return COINGECKO_ID_BY_SYMBOL[withoutMock];
  }

  return null;
}

export function resolveCoingeckoIdsBySymbol(
  symbols: string[],
): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const symbol of symbols) {
    out[symbol] = resolveCoingeckoId(symbol);
  }
  return out;
}
