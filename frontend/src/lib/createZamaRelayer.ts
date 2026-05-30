import { RelayerWeb, SepoliaConfig } from '@zama-fhe/react-sdk';
import { getRpcUrlForChainId, SEPOLIA_CHAIN_ID } from './chains';

const DEFAULT_RELAYER_WEB_ORIGIN = 'https://relayer-web-proxy-production.up.railway.app';

function relayOrigin(): string {
  const raw = import.meta.env.VITE_RELAYER_WEB_ORIGIN;
  const s = typeof raw === 'string' && raw.trim() ? raw.trim() : DEFAULT_RELAYER_WEB_ORIGIN;
  return s.replace(/\/+$/, '');
}

function normalizeRelayerWebHttpBase(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/v2')) return trimmed;
  return `${trimmed}/v2`;
}

function relayerWebBaseForChainId(chainId: number): string {
  return normalizeRelayerWebHttpBase(`${relayOrigin()}/api/relayer/${chainId}`);
}

export function createZamaRelayer(getChainId: () => number | Promise<number>) {
  return new RelayerWeb({
    getChainId: () => Promise.resolve(getChainId()),
    transports: {
      [SepoliaConfig.chainId]: {
        ...SepoliaConfig,
        relayerUrl: relayerWebBaseForChainId(SepoliaConfig.chainId),
        network: getRpcUrlForChainId(SEPOLIA_CHAIN_ID) || SepoliaConfig.network,
      },
    },
  });
}
