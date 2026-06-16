import type { PublicClient, TransactionReceipt } from 'viem';

export async function waitForConfirmedTransaction(
  publicClient: PublicClient | undefined,
  hash: `0x${string}`,
): Promise<TransactionReceipt> {
  if (!publicClient) {
    throw new Error('Network client not ready. Try again in a moment.');
  }

  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status === 'reverted') {
    throw new Error('Transaction failed on-chain.');
  }

  return receipt;
}
