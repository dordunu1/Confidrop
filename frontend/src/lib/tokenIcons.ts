import type { RegistryPairRow } from './registryConfig';

const SLUG_BY_TICKER: Record<string, string> = {
  bron: 'bron',
  tgbp: 'tgbp',
  usdc: 'usdc',
  steakcusdc: 'steakcusdc',
  usdt: 'usdt',
  weth: 'weth',
  xaut: 'xaut',
  zama: 'zama',
};

/** Public paths under `frontend/public/icons/`. */
const ICON_PATH_BY_SLUG: Record<string, string> = {
  bron: '/icons/bron.png',
  steakcusdc: '/icons/image.avif',
  tgbp: '/icons/tgbp.avif',
  usdc: '/icons/usdc.png',
  usdt: '/icons/usdt.png',
  weth: '/icons/weth.png',
  xaut: '/icons/xaut.png',
  zama: '/icons/zama.png',
  ethereum: '/icons/ethereum.svg',
  sepolia: '/icons/sepolia.svg',
};

export function underlyingTicker(pair: RegistryPairRow): string {
  return pair.symbol.replace(/^c/i, '').replace(/Mock$/i, '');
}

export function iconSlugForPair(pair: RegistryPairRow): string {
  const ticker = underlyingTicker(pair).toLowerCase();
  return SLUG_BY_TICKER[ticker] ?? ticker.replace(/[^a-z0-9]/g, '');
}

export function iconSlugFromSymbol(symbol: string): string {
  const ticker = symbol.replace(/^c/i, '').replace(/Mock$/i, '').toLowerCase();
  return SLUG_BY_TICKER[ticker] ?? ticker.replace(/[^a-z0-9]/g, '');
}

export function iconUrlForSlug(slug: string): string | undefined {
  return ICON_PATH_BY_SLUG[slug];
}

export function iconUrlForSymbol(symbol: string): string | undefined {
  return iconUrlForSlug(iconSlugFromSymbol(symbol));
}
