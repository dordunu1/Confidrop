import type { Address } from 'viem';

export type ServerEnv = {
  port: number;
  rpcUrl: string;
  chainId: number;
  adminPrivateKey: `0x${string}`;
  relayerWebOrigin: string;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  supabasePublishKey: string | null;
  issueApiSecret: string | null;
  allowedOrigins: string[];
};

const DEFAULT_RELAYER_WEB_ORIGIN = 'https://relayer-web-proxy-production.up.railway.app';

function required(name: string): string {
  const value = process.env[name];
  if (!value?.trim()) {
    throw new Error(`Missing required env: ${name}`);
  }
  return value.trim();
}

function optional(name: string): string | null {
  const value = process.env[name];
  return value?.trim() ? value.trim() : null;
}

function parsePrivateKey(raw: string): `0x${string}` {
  const trimmed = raw.trim();
  const hex = trimmed.startsWith('0x') ? trimmed : `0x${trimmed}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error('ADMIN_PRIVATE_KEY must be a 32-byte hex private key');
  }
  return hex as `0x${string}`;
}

export function loadEnv(): ServerEnv {
  const allowedOriginsRaw = optional('ALLOWED_ORIGINS') ?? 'http://localhost:5173';
  const allowedOrigins = allowedOriginsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    port: Number(process.env.PORT ?? '8787'),
    rpcUrl: required('RPC_URL'),
    chainId: Number(process.env.CHAIN_ID ?? '11155111'),
    adminPrivateKey: parsePrivateKey(required('ADMIN_PRIVATE_KEY')),
    relayerWebOrigin: optional('RELAYER_WEB_ORIGIN') ?? DEFAULT_RELAYER_WEB_ORIGIN,
    supabaseUrl: required('SUPABASE_URL'),
    supabaseServiceRoleKey: required('SUPABASE_SERVICE_ROLE_KEY'),
    supabasePublishKey: optional('SUPABASE_PUBLISH_KEY'),
    issueApiSecret: optional('ISSUE_API_SECRET'),
    allowedOrigins,
  };
}

export type IssueRowStatus = 'pending' | 'encrypting' | 'signing' | 'done' | 'error';

export type IssueRecipientInput = {
  address: Address;
  amount: bigint;
  amountLabel: string;
};

export type IssuedClaimResult = {
  recipient: Address;
  amount: string;
  encryptedInput: { handle: `0x${string}`; inputProof: `0x${string}` };
  signature: `0x${string}`;
};

export type IssueJobStatus =
  | 'queued'
  | 'running'
  | 'publishing'
  | 'done'
  | 'error';

export type IssueJobInput = {
  airdropAddress: Address;
  chainId: number;
  tokenSymbol?: string;
  /** Creator wallet for Supabase History (not the on-chain claim authorizer). */
  operatorAddress?: Address;
  recipients: IssueRecipientInput[];
};

export type IssueJob = {
  id: string;
  status: IssueJobStatus;
  input: IssueJobInput;
  currentIndex: number;
  doneCount: number;
  rowStatuses: IssueRowStatus[];
  issued: IssuedClaimResult[];
  error: string | null;
  createdAt: number;
};
