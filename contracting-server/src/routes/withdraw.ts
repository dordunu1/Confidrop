import { Hono } from 'hono';
import { getAddress, isAddress, type Address } from 'viem';
import type { ServerEnv } from '../env.js';
import { createTokenOpsClients } from '../tokenops/clients.js';
import {
  readAirdropRecoverySnapshot,
  withdrawAirdropToRecipient,
} from '../tokenops/withdrawAirdrop.js';
import { checkIssueApiAuth } from './auth.js';

type WithdrawRequestBody = {
  airdropAddress?: string;
  recipientAddress?: string;
};

export function withdrawRoutes(env: ServerEnv) {
  const app = new Hono();
  const clients = createTokenOpsClients(env);

  app.get('/:airdropAddress/recovery-status', async (c) => {
    const authError = checkIssueApiAuth(c, env);
    if (authError) return authError;

    const raw = c.req.param('airdropAddress');
    if (!raw || !isAddress(raw)) {
      return c.json({ error: 'Invalid airdropAddress' }, 400);
    }

    try {
      const status = await readAirdropRecoverySnapshot(
        clients.publicClient,
        getAddress(raw),
      );
      return c.json(status);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Failed to read airdrop status';
      return c.json({ error: message }, 500);
    }
  });

  app.post('/withdraw', async (c) => {
    const authError = checkIssueApiAuth(c, env);
    if (authError) return authError;

    let body: WithdrawRequestBody;
    try {
      body = await c.req.json<WithdrawRequestBody>();
    } catch {
      return c.json({ error: 'Invalid JSON body' }, 400);
    }

    const airdropRaw = body.airdropAddress;
    const recipientRaw = body.recipientAddress;
    if (!airdropRaw || !isAddress(airdropRaw)) {
      return c.json({ error: 'Invalid airdropAddress' }, 400);
    }
    if (!recipientRaw || !isAddress(recipientRaw)) {
      return c.json({ error: 'Invalid recipientAddress' }, 400);
    }

    const airdropAddress = getAddress(airdropRaw) as Address;
    const recipientAddress = getAddress(recipientRaw) as Address;

    try {
      const hash = await withdrawAirdropToRecipient({
        publicClient: clients.publicClient,
        walletClient: clients.walletClient,
        airdropAddress,
        recipientAddress,
      });

      await clients.publicClient.waitForTransactionReceipt({ hash });

      return c.json({
        txHash: hash,
        airdropAddress,
        recipientAddress,
        adminAddress: clients.adminAddress,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Withdraw failed';
      return c.json({ error: message }, 400);
    }
  });

  return app;
}
