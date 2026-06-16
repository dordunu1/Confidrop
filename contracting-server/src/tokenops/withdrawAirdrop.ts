import type { Address, Hex, PublicClient, WalletClient } from 'viem';
import { parseAbiItem } from 'viem';
import { createConfidentialAirdropClient } from '@tokenops/sdk/fhe-airdrop';

export type AirdropRecoveryStatus = {
  endTime: number;
  hasClaimEnded: boolean;
  isClaimWindowActive: boolean;
  canExtendClaimWindow: boolean;
};

export type AirdropWithdrawRecord = {
  hasWithdrawn: boolean;
  recipientAddress?: Address;
  adminAddress?: Address;
  txHash?: Hex;
  blockNumber?: number;
};

export type AirdropRecoverySnapshot = AirdropRecoveryStatus & {
  withdrawal: AirdropWithdrawRecord;
};

const withdrawnEvent = parseAbiItem(
  'event Withdrawn(address indexed admin, address indexed recipient)',
);

export async function readAirdropWithdrawRecord(
  publicClient: PublicClient,
  airdropAddress: Address,
): Promise<AirdropWithdrawRecord> {
  const logs = await publicClient.getLogs({
    address: airdropAddress,
    event: withdrawnEvent,
    fromBlock: 0n,
    toBlock: 'latest',
  });

  if (logs.length === 0) {
    return { hasWithdrawn: false };
  }

  const latest = logs[logs.length - 1]!;
  return {
    hasWithdrawn: true,
    adminAddress: latest.args.admin,
    recipientAddress: latest.args.recipient,
    txHash: latest.transactionHash,
    blockNumber: Number(latest.blockNumber),
  };
}

export async function readAirdropRecoverySnapshot(
  publicClient: PublicClient,
  airdropAddress: Address,
): Promise<AirdropRecoverySnapshot> {
  const [status, withdrawal] = await Promise.all([
    readAirdropRecoveryStatus(publicClient, airdropAddress),
    readAirdropWithdrawRecord(publicClient, airdropAddress),
  ]);

  return { ...status, withdrawal };
}

export async function readAirdropRecoveryStatus(
  publicClient: PublicClient,
  airdropAddress: Address,
): Promise<AirdropRecoveryStatus> {
  const client = createConfidentialAirdropClient({
    publicClient,
    address: airdropAddress,
  });

  const [endTime, hasClaimEnded, isClaimWindowActive, canExtendClaimWindow] = await Promise.all([
    client.endTime(),
    client.hasClaimEnded(),
    client.isClaimWindowActive(),
    client.canExtendClaimWindow(),
  ]);

  return { endTime, hasClaimEnded, isClaimWindowActive, canExtendClaimWindow };
}

export async function withdrawAirdropToRecipient(params: {
  publicClient: PublicClient;
  walletClient: WalletClient;
  airdropAddress: Address;
  recipientAddress: Address;
}): Promise<Hex> {
  const client = createConfidentialAirdropClient({
    publicClient: params.publicClient,
    walletClient: params.walletClient,
    address: params.airdropAddress,
  });

  const status = await readAirdropRecoveryStatus(params.publicClient, params.airdropAddress);
  if (!status.hasClaimEnded) {
    const endsAt = new Date(status.endTime * 1000).toISOString();
    throw new Error(`Claim window is still open. Recovery is available after ${endsAt}.`);
  }

  const withdrawal = await readAirdropWithdrawRecord(params.publicClient, params.airdropAddress);
  if (withdrawal.hasWithdrawn) {
    const recipient = withdrawal.recipientAddress ?? 'another address';
    throw new Error(
      `This campaign was already withdrawn to ${recipient}. Connect that wallet to view the confidential balance.`,
    );
  }

  return client.withdraw(params.recipientAddress);
}
