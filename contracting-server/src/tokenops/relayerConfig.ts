const DEFAULT_RELAYER_WEB_ORIGIN = 'https://relayer-web-proxy-production.up.railway.app';

function normalizeRelayerWebHttpBase(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/v2')) return trimmed;
  return `${trimmed}/v2`;
}

export function relayerWebBaseForChain(chainId: number, origin?: string): string {
  const base = (origin?.trim() || DEFAULT_RELAYER_WEB_ORIGIN).replace(/\/+$/, '');
  return normalizeRelayerWebHttpBase(`${base}/api/relayer/${chainId}`);
}
