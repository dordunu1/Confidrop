import type { AdminVestingSchedule } from '@/lib/supabase/adminRepository';

export type AdminVestingSingleEntry = {
  kind: 'single';
  row: AdminVestingSchedule;
  sortAt: string;
};

export type AdminVestingBatchEntry = {
  kind: 'batch';
  batchId: string;
  rows: AdminVestingSchedule[];
  sortAt: string;
};

export type AdminVestingListEntry = AdminVestingSingleEntry | AdminVestingBatchEntry;

export function groupAdminVestingSchedules(
  rows: AdminVestingSchedule[],
): AdminVestingListEntry[] {
  const batchMap = new Map<string, AdminVestingSchedule[]>();
  const singles: AdminVestingSchedule[] = [];

  for (const row of rows) {
    if (row.batchId) {
      const list = batchMap.get(row.batchId) ?? [];
      list.push(row);
      batchMap.set(row.batchId, list);
    } else {
      singles.push(row);
    }
  }

  const entries: AdminVestingListEntry[] = singles.map((row) => ({
    kind: 'single',
    row,
    sortAt: row.createdAt,
  }));

  for (const [batchId, batchRows] of batchMap) {
    if (batchRows.length === 1) {
      const row = batchRows[0]!;
      entries.push({ kind: 'single', row, sortAt: row.createdAt });
      continue;
    }
    const sorted = [...batchRows].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    entries.push({
      kind: 'batch',
      batchId,
      rows: sorted,
      sortAt: sorted[0]?.createdAt ?? new Date().toISOString(),
    });
  }

  return entries.sort(
    (a, b) => new Date(b.sortAt).getTime() - new Date(a.sortAt).getTime(),
  );
}

export function findAdminVestingRow(
  rows: AdminVestingSchedule[],
  manager: string,
  vestingId: string,
): AdminVestingSchedule | null {
  return (
    rows.find(
      (r) =>
        r.managerAddress.toLowerCase() === manager.toLowerCase() &&
        r.vestingId.toLowerCase() === vestingId.toLowerCase(),
    ) ?? null
  );
}

export function findAdminVestingBatch(
  entries: AdminVestingListEntry[],
  batchId: string,
): AdminVestingBatchEntry | null {
  const hit = entries.find((e) => e.kind === 'batch' && e.batchId === batchId);
  return hit?.kind === 'batch' ? hit : null;
}
