import { Hono } from 'hono';
import { getAddress, isAddress, type Address } from 'viem';
import type { IssueJobInput, IssueRecipientInput, ServerEnv } from '../env.js';
import { createTokenOpsClients } from '../tokenops/clients.js';
import { runIssueJob } from '../jobs/runIssueJob.js';
import { jobStore, jobToResponse } from '../jobs/store.js';

type IssueRequestBody = {
  airdropAddress?: string;
  chainId?: number;
  tokenSymbol?: string;
  operatorAddress?: string;
  adminAddress?: string;
  recipients?: Array<{ address?: string; amount?: string; amountLabel?: string }>;
};

function parseRecipients(raw: IssueRequestBody['recipients']): IssueRecipientInput[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('recipients must be a non-empty array');
  }

  return raw.map((row, index) => {
    const addr = row.address;
    if (!addr || !isAddress(addr)) {
      throw new Error(`Invalid recipient address at index ${index}`);
    }
    const amountRaw = row.amount;
    if (!amountRaw || !/^\d+$/.test(amountRaw)) {
      throw new Error(`Invalid amount at index ${index} — expected uint64 string`);
    }
    const amount = BigInt(amountRaw);
    if (amount <= 0n) {
      throw new Error(`Amount must be positive at index ${index}`);
    }
    return {
      address: getAddress(addr),
      amount,
      amountLabel: row.amountLabel ?? amountRaw,
    };
  });
}

import { checkIssueApiAuth } from './auth.js';

export function issueRoutes(env: ServerEnv) {
  const app = new Hono();
  const clients = createTokenOpsClients(env);

  app.post('/issue', async (c) => {
    const authError = checkIssueApiAuth(c, env);
    if (authError) return authError;

    let body: IssueRequestBody;
    try {
      body = await c.req.json<IssueRequestBody>();
    } catch {
      return c.json({ error: 'Invalid JSON body' }, 400);
    }

    const airdropRaw = body.airdropAddress;
    if (!airdropRaw || !isAddress(airdropRaw)) {
      return c.json({ error: 'Invalid airdropAddress' }, 400);
    }

    let recipients: IssueRecipientInput[];
    try {
      recipients = parseRecipients(body.recipients);
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : 'Invalid recipients' }, 400);
    }

    const operatorRaw = body.operatorAddress ?? body.adminAddress;
    const operatorAddress =
      operatorRaw && isAddress(operatorRaw) ? getAddress(operatorRaw) : undefined;

    const input: IssueJobInput = {
      airdropAddress: getAddress(airdropRaw),
      chainId: body.chainId ?? env.chainId,
      tokenSymbol: body.tokenSymbol,
      operatorAddress,
      recipients,
    };

    const job = jobStore.create(input);

    void runIssueJob(job, env, clients);

    return c.json(
      {
        jobId: job.id,
        total: recipients.length,
        status: 'queued',
        adminAddress: clients.adminAddress,
      },
      202,
    );
  });

  app.get('/issue/:jobId', (c) => {
    const authError = checkIssueApiAuth(c, env);
    if (authError) return authError;

    const jobId = c.req.param('jobId');
    const job = jobStore.get(jobId);
    if (!job) {
      return c.json({ error: 'Job not found' }, 404);
    }
    return c.json(jobToResponse(job));
  });

  return app;
}
