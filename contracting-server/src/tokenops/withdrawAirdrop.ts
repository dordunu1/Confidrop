import type { Address, Hex, PublicClient, WalletClient } from 'viem';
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
  txHash?: Hex;
  withdrawnAt?: string;
};

export type AirdropRecoverySnapshot = AirdropRecoveryStatus & {
  withdrawal: AirdropWithdrawRecord;
};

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

  return client.withdraw(params.recipientAddress);
}

export async function extendAirdropClaimWindow(params: {
  publicClient: PublicClient;
  walletClient: WalletClient;
  airdropAddress: Address;
  extendDays: number;
}): Promise<{ hash: Hex; newEndTime: number }> {
  if (!Number.isInteger(params.extendDays) || params.extendDays < 1 || params.extendDays > 365) {
    throw new Error('extendDays must be an integer between 1 and 365.');
  }

  const status = await readAirdropRecoveryStatus(params.publicClient, params.airdropAddress);
  if (!status.canExtendClaimWindow) {
    throw new Error('This campaign was deployed without claim window extension enabled.');
  }

  const now = Math.floor(Date.now() / 1000);
  const base = Math.max(status.endTime, now);
  const newEndTime = base + params.extendDays * 86400;

  if (newEndTime <= status.endTime) {
    throw new Error('New end time must be later than the current claim window end.');
  }

  const client = createConfidentialAirdropClient({
    publicClient: params.publicClient,
    walletClient: params.walletClient,
    address: params.airdropAddress,
  });

  const hash = await client.extendClaimWindow(newEndTime);
  return { hash, newEndTime };
}

export async function setAirdropClaimsPaused(params: {
  publicClient: PublicClient;
  walletClient: WalletClient;
  airdropAddress: Address;
  paused: boolean;
}): Promise<Hex> {
  const client = createConfidentialAirdropClient({
    publicClient: params.publicClient,
    walletClient: params.walletClient,
    address: params.airdropAddress,
  });

  return client.setPaused(params.paused);
}
