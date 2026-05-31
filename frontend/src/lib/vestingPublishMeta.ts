import type { VestingBatchRow } from '@/lib/vestingBatch';

export type VestingPublishMeta = {
  memberName?: string;
  memberRole?: string;
  startTimestamp?: number;
  endTimestamp?: number;
  cliffSeconds?: number;
  releaseIntervalSecs?: number;
};

export function publishMetaFromBatchRow(
  row: VestingBatchRow,
  startTimestamp: number,
): VestingPublishMeta {
  const meta: VestingPublishMeta = {
    startTimestamp,
    endTimestamp: startTimestamp + row.durationDays * 86400,
    cliffSeconds: row.cliffDays * 86400,
    releaseIntervalSecs: row.releaseIntervalSecs,
  };
  if (row.memberName?.trim()) meta.memberName = row.memberName.trim();
  if (row.memberRole?.trim()) meta.memberRole = row.memberRole.trim();
  return meta;
}

export function publishMetaFromSingle(args: {
  memberName?: string;
  memberRole?: string;
  startTimestamp: number;
  durationDays: number;
  cliffDays: number;
  releaseIntervalSecs: number;
}): VestingPublishMeta {
  const meta: VestingPublishMeta = {
    startTimestamp: args.startTimestamp,
    endTimestamp: args.startTimestamp + args.durationDays * 86400,
    cliffSeconds: args.cliffDays * 86400,
    releaseIntervalSecs: args.releaseIntervalSecs,
  };
  if (args.memberName?.trim()) meta.memberName = args.memberName.trim();
  if (args.memberRole?.trim()) meta.memberRole = args.memberRole.trim();
  return meta;
}
