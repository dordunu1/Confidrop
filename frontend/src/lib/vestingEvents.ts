import {
  confidentialVestingManagerAbi,
  type VestingParams,
} from '@tokenops/sdk/fhe-vesting';
import type { PublicClient, TransactionReceipt } from 'viem';
import { parseEventLogs } from 'viem';

export function parseVestingIdFromReceipt(receipt: TransactionReceipt): `0x${string}` {
  const ids = parseAllVestingIdsFromReceipt(receipt);
  if (!ids[0]) throw new Error('VestingCreated event not found in receipt');
  return ids[0];
}

export function parseAllVestingIdsFromReceipt(receipt: TransactionReceipt): `0x${string}`[] {
  const events = parseEventLogs({
    abi: confidentialVestingManagerAbi,
    eventName: 'VestingCreated',
    logs: receipt.logs,
  });
  if (!events.length) throw new Error('VestingCreated event not found in receipt');
  return events.map((e) => e.args.vestingId as `0x${string}`);
}

export function buildVestingParams(args: {
  recipient: `0x${string}`;
  startTimestamp: number;
  durationDays: number;
  cliffDays: number;
  releaseIntervalSecs?: number;
  initialUnlockBps: number;
  isRevocable: boolean;
}): VestingParams {
  const end = args.startTimestamp + args.durationDays * 86400;
  return {
    recipient: args.recipient,
    startTimestamp: args.startTimestamp,
    endTimestamp: end,
    cliffSeconds: args.cliffDays * 86400,
    releaseIntervalSecs: args.releaseIntervalSecs ?? 0,
    timelockSeconds: 0,
    initialUnlockBps: args.initialUnlockBps,
    cliffAmountBps: 0,
    isRevocable: args.isRevocable,
  };
}

export async function waitAndParseVestingId(
  publicClient: PublicClient,
  hash: `0x${string}`,
): Promise<{ receipt: TransactionReceipt; vestingId: `0x${string}` }> {
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  const vestingId = parseVestingIdFromReceipt(receipt);
  return { receipt, vestingId };
}

export async function waitAndParseAllVestingIds(
  publicClient: PublicClient,
  hash: `0x${string}`,
): Promise<{ receipt: TransactionReceipt; vestingIds: `0x${string}`[] }> {
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  const vestingIds = parseAllVestingIdsFromReceipt(receipt);
  return { receipt, vestingIds };
}
