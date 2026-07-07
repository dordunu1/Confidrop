import type { Address } from 'viem';
import type { IssuedClaim } from '@/lib/claimPayload';
import { SEPOLIA_CHAIN_ID } from '@/lib/chains';

export type IssueStepStatus = 'pending' | 'encrypting' | 'signing' | 'done' | 'error';

export type IssueJobRequest = {
  airdropAddress: Address;
  chainId?: number;
  tokenSymbol?: string;
  /** Connected wallet that created/funded — stored in Supabase for History. */
  operatorAddress?: Address;
  /** @deprecated Use operatorAddress. Kept for backward compatibility with older servers. */
  adminAddress?: Address;
  recipients: Array<{
    address: Address;
    amount: string;
    amountLabel?: string;
  }>;
};

export type IssueJobStatusResponse = {
  jobId: string;
  status: 'queued' | 'running' | 'publishing' | 'done' | 'error';
  currentIndex: number;
  total: number;
  doneCount: number;
  rows: Array<{ address: string; status: IssueStepStatus }>;
  issued?: IssuedClaim[];
  error?: string | null;
};

const DEFAULT_MIN_RECIPIENTS = 6;

export function getIssueApiUrl(): string | null {
  const raw = import.meta.env.VITE_ISSUE_API_URL;
  return typeof raw === 'string' && raw.trim() ? raw.trim().replace(/\/+$/, '') : null;
}

export function getIssueApiMinRecipients(): number {
  const raw = import.meta.env.VITE_ISSUE_API_MIN_RECIPIENTS;
  const parsed = raw != null ? Number(raw) : DEFAULT_MIN_RECIPIENTS;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MIN_RECIPIENTS;
}

export function isIssueApiConfigured(): boolean {
  return Boolean(getIssueApiUrl());
}

export function shouldSuggestBackendIssue(_recipientCount?: number): boolean {
  return isIssueApiConfigured();
}

function authHeaders(): HeadersInit {
  const secret = import.meta.env.VITE_ISSUE_API_SECRET;
  if (typeof secret === 'string' && secret.trim()) {
    return { Authorization: `Bearer ${secret.trim()}` };
  }
  return {};
}

export async function startIssueJob(body: IssueJobRequest): Promise<{ jobId: string; total: number }> {
  const apiUrl = getIssueApiUrl();
  if (!apiUrl) {
    throw new Error('Issue API is not configured (VITE_ISSUE_API_URL).');
  }

  const res = await fetch(`${apiUrl}/api/airdrop/issue`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({
      airdropAddress: body.airdropAddress,
      chainId: body.chainId ?? SEPOLIA_CHAIN_ID,
      tokenSymbol: body.tokenSymbol,
      operatorAddress: body.operatorAddress ?? body.adminAddress,
      adminAddress: body.operatorAddress ?? body.adminAddress,
      recipients: body.recipients,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Issue API error (${res.status})`);
  }

  const data = (await res.json()) as { jobId: string; total: number };
  return data;
}

export async function getIssueJobStatus(jobId: string): Promise<IssueJobStatusResponse> {
  const apiUrl = getIssueApiUrl();
  if (!apiUrl) {
    throw new Error('Issue API is not configured.');
  }

  const res = await fetch(`${apiUrl}/api/airdrop/issue/${jobId}`, {
    headers: authHeaders(),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Issue API error (${res.status})`);
  }

  return res.json() as Promise<IssueJobStatusResponse>;
}

export function mapApiStatusToProgress(
  status: IssueJobStatusResponse,
): { currentIndex: number; statuses: IssueStepStatus[] } {
  return {
    currentIndex: status.currentIndex,
    statuses: status.rows.map((r) => r.status),
  };
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Poll until the contracting server reports `done` or `error`. */
export async function pollIssueJobUntilSettled(
  jobId: string,
  onProgress?: (status: IssueJobStatusResponse) => void,
): Promise<IssueJobStatusResponse> {
  for (;;) {
    const status = await getIssueJobStatus(jobId);
    onProgress?.(status);
    if (status.status === 'done' || status.status === 'error') {
      return status;
    }
    await sleep(1000);
  }
}
