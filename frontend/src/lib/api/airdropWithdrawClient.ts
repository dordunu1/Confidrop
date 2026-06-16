import type { Address, Hex } from 'viem';
import { getIssueApiUrl, isIssueApiConfigured } from '@/lib/api/issueClaimsClient';

export type AirdropWithdrawRecord = {
  hasWithdrawn: boolean;
  recipientAddress?: Address;
  adminAddress?: Address;
  txHash?: Hex;
  blockNumber?: number;
};

export type AirdropRecoveryStatus = {
  endTime: number;
  hasClaimEnded: boolean;
  isClaimWindowActive: boolean;
  canExtendClaimWindow: boolean;
  withdrawal: AirdropWithdrawRecord;
};

export type AirdropWithdrawResult = {
  txHash: Hex;
  airdropAddress: Address;
  recipientAddress: Address;
  adminAddress: Address;
};

function authHeaders(): HeadersInit {
  const secret = import.meta.env.VITE_ISSUE_API_SECRET;
  if (typeof secret === 'string' && secret.trim()) {
    return { Authorization: `Bearer ${secret.trim()}` };
  }
  return {};
}

export async function fetchAirdropRecoveryStatus(
  airdropAddress: Address,
): Promise<AirdropRecoveryStatus> {
  const apiUrl = getIssueApiUrl();
  if (!apiUrl) {
    throw new Error('Contracting server is not configured (VITE_ISSUE_API_URL).');
  }

  const res = await fetch(`${apiUrl}/api/airdrop/${airdropAddress}/recovery-status`, {
    headers: authHeaders(),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Recovery status error (${res.status})`);
  }

  const data = (await res.json()) as AirdropRecoveryStatus & {
    withdrawal?: AirdropWithdrawRecord;
  };

  return {
    ...data,
    withdrawal: data.withdrawal ?? { hasWithdrawn: false },
  };
}

export async function withdrawAirdropRemaining(params: {
  airdropAddress: Address;
  recipientAddress: Address;
}): Promise<AirdropWithdrawResult> {
  const apiUrl = getIssueApiUrl();
  if (!apiUrl) {
    throw new Error('Contracting server is not configured (VITE_ISSUE_API_URL).');
  }

  const res = await fetch(`${apiUrl}/api/airdrop/withdraw`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({
      airdropAddress: params.airdropAddress,
      recipientAddress: params.recipientAddress,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Withdraw error (${res.status})`);
  }

  return res.json() as Promise<AirdropWithdrawResult>;
}

export { isIssueApiConfigured };
