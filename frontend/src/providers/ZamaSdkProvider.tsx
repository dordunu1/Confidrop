import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { Address, EIP1193Provider } from 'viem';
import { usePublicClient, useWalletClient } from 'wagmi';
import { ViemSigner } from '@zama-fhe/sdk/viem';
import {
  ZamaProvider,
  IndexedDBStorage,
  indexedDBStorage,
  useZamaSDK,
  type ZamaSDK,
} from '@zama-fhe/react-sdk';
import { createZamaRelayer } from '@/lib/createZamaRelayer';
import { REGISTRY_ADDRESSES } from '@/lib/registryConfig';

const ZAMA_WALLET_SESSION_DB = 'ctoken-zama-session-v1';
const zamaWalletSessionStorage =
  typeof indexedDB !== 'undefined'
    ? new IndexedDBStorage(ZAMA_WALLET_SESSION_DB, 1, 'session')
    : indexedDBStorage;

const ZAMA_KEYPAIR_TTL_SEC = 86_400;
const ZAMA_SESSION_TTL_SEC = ZAMA_KEYPAIR_TTL_SEC;

const ZamaCtx = createContext<ZamaSDK | null>(null);

export function useOptionalZamaSDK(): ZamaSDK | null {
  return useContext(ZamaCtx);
}

function getEthereum(): EIP1193Provider | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as Window & { ethereum?: EIP1193Provider }).ethereum;
}

function ZamaSdkBridge({ children }: { children: ReactNode }) {
  const sdk = useZamaSDK();
  return <ZamaCtx.Provider value={sdk}>{children}</ZamaCtx.Provider>;
}

/**
 * Always mounts ZamaProvider (read-only signer when wallet disconnected) so registry
 * hooks like useTokenPairsRegistry work on every page before connect.
 */
export function ZamaSdkProvider({ children }: { children: ReactNode }) {
  const { data: walletClient } = useWalletClient();
  const publicClient = usePublicClient();

  const registryAddresses = useMemo(() => {
    const out: Record<number, Address> = {};
    for (const [id, addr] of Object.entries(REGISTRY_ADDRESSES)) {
      if (addr) out[Number(id)] = addr;
    }
    return out;
  }, []);

  const { signer, relayer } = useMemo(() => {
    if (!publicClient) {
      return {
        signer: null as ViemSigner | null,
        relayer: null as ReturnType<typeof createZamaRelayer> | null,
      };
    }
    const ethereum = getEthereum();
    if (walletClient) {
      const signer = new ViemSigner({
        walletClient,
        publicClient,
        ...(ethereum ? { ethereum } : {}),
      });
      return { signer, relayer: createZamaRelayer(() => signer.getChainId()) };
    }
    const signer = new ViemSigner({ publicClient });
    return { signer, relayer: createZamaRelayer(() => publicClient.getChainId()) };
  }, [walletClient, publicClient]);

  if (!publicClient || !signer || !relayer) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[var(--color-bg-light)] text-sm text-[var(--color-text-secondary)]">
        Preparing Zama SDK…
      </div>
    );
  }

  return (
    <ZamaProvider
      relayer={relayer}
      signer={signer}
      registryAddresses={registryAddresses}
      storage={indexedDBStorage}
      sessionStorage={zamaWalletSessionStorage}
      sessionTTL={ZAMA_SESSION_TTL_SEC}
      keypairTTL={ZAMA_KEYPAIR_TTL_SEC}
    >
      <ZamaSdkBridge>{children}</ZamaSdkBridge>
    </ZamaProvider>
  );
}
