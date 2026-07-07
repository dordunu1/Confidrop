import { getAddress, isAddress, type Address } from 'viem';
import type { RecipientRow } from '@/lib/recipients';

export type PersistedIssueJobRecipient = {
  address: string;
  amount: string;
  amountLabel: string;
};

export type PersistedIssueJob = {
  jobId: string;
  airdropAddress: string;
  operatorAddress?: string;
  tokenAddress?: string;
  tokenSymbol?: string;
  recipients: PersistedIssueJobRecipient[];
};

const STORAGE_KEY = 'confidrop-airdrop-issue-job';

export function persistIssueJob(job: PersistedIssueJob): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(job));
  } catch {
    // Private mode or quota — resume after refresh is best-effort.
  }
}

export function readPersistedIssueJob(): PersistedIssueJob | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as PersistedIssueJob;
    if (!data.jobId || !isAddress(data.airdropAddress)) return null;
    if (!Array.isArray(data.recipients) || data.recipients.length === 0) return null;
    for (const row of data.recipients) {
      if (!row.address || !isAddress(row.address) || !/^\d+$/.test(row.amount)) {
        return null;
      }
    }
    if (data.operatorAddress && !isAddress(data.operatorAddress)) return null;
    if (data.tokenAddress && !isAddress(data.tokenAddress)) return null;
    return data;
  } catch {
    return null;
  }
}

export function clearPersistedIssueJob(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function persistedRecipientsToRows(
  rows: PersistedIssueJobRecipient[],
): RecipientRow[] {
  return rows.map((row) => ({
    address: getAddress(row.address),
    amount: BigInt(row.amount),
    amountLabel: row.amountLabel,
  }));
}

export function readAirdropWizardBoot(): {
  step: 'operator' | 'campaign' | 'recipients' | 'issue' | 'share';
  airdropAddress: Address | null;
  recipients: RecipientRow[];
  resumeJobId: string | null;
} {
  const persisted = readPersistedIssueJob();
  if (!persisted) {
    return { step: 'operator', airdropAddress: null, recipients: [], resumeJobId: null };
  }
  return {
    step: 'issue',
    airdropAddress: getAddress(persisted.airdropAddress),
    recipients: persistedRecipientsToRows(persisted.recipients),
    resumeJobId: persisted.jobId,
  };
}

export function hasPersistedIssueJob(): boolean {
  return readPersistedIssueJob() != null;
}

export function operatorMatchesPersistedJob(
  operatorAddress: Address | undefined,
  persisted: PersistedIssueJob,
): boolean {
  if (!persisted.operatorAddress) return true;
  if (!operatorAddress) return true;
  return (
    getAddress(operatorAddress).toLowerCase() ===
    getAddress(persisted.operatorAddress).toLowerCase()
  );
}
