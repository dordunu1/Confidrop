import { createPublicClient, createWalletClient, http } from 'viem';
import { sepolia } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import { RelayerNode, SepoliaConfig } from '@zama-fhe/sdk/node';
import type { ServerEnv } from '../env.js';
import { relayerWebBaseForChain } from './relayerConfig.js';

export function createTokenOpsClients(env: ServerEnv) {
  const account = privateKeyToAccount(env.adminPrivateKey);

  const publicClient = createPublicClient({
    chain: sepolia,
    transport: http(env.rpcUrl),
  });

  const walletClient = createWalletClient({
    account,
    chain: sepolia,
    transport: http(env.rpcUrl),
  });

  const encryptor = new RelayerNode({
    transports: {
      [SepoliaConfig.chainId]: {
        ...SepoliaConfig,
        relayerUrl: relayerWebBaseForChain(SepoliaConfig.chainId, env.relayerWebOrigin),
        network: env.rpcUrl,
      },
    },
    getChainId: async () => env.chainId,
  });

  return { publicClient, walletClient, encryptor, adminAddress: account.address };
}

export type TokenOpsClients = ReturnType<typeof createTokenOpsClients>;
