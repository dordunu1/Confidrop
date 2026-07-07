import { Hono } from 'hono';
import { getAddress, isAddress, type Address } from 'viem';
import type { ServerEnv } from '../env.js';
import { createTokenOpsClients } from '../tokenops/clients.js';
import {
  getCampaignWithdrawRecord,
  recordCampaignWithdraw,
} from '../supabase/campaignWithdraw.js';
import { recordCampaignClaimWindowExtend } from '../supabase/campaignClaimWindow.js';
import {
  extendAirdropClaimWindow,
  readAirdropRecoveryStatus,
  setAirdropClaimsPaused,
  withdrawAirdropToRecipient,
} from '../tokenops/withdrawAirdrop.js';
import { checkIssueApiAuth } from './auth.js';

type WithdrawRequestBody = {
  airdropAddress?: string;
  recipientAddress?: string;
};

type ExtendRequestBody = {
  airdropAddress?: string;
  extendDays?: number;
};

type PauseRequestBody = {
  airdropAddress?: string;
  paused?: boolean;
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

    const airdropAddress = getAddress(raw) as Address;

    try {
      const [status, withdrawal] = await Promise.all([
        readAirdropRecoveryStatus(clients.publicClient, airdropAddress),
        getCampaignWithdrawRecord(env, airdropAddress),
      ]);

      return c.json({ ...status, withdrawal });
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
      const existing = await getCampaignWithdrawRecord(env, airdropAddress);
      if (existing.hasWithdrawn) {
        const recipient = existing.recipientAddress ?? 'another address';
        throw new Error(
          `This campaign was already withdrawn to ${recipient}. Connect that wallet to view the confidential balance.`,
        );
      }

      const hash = await withdrawAirdropToRecipient({
        publicClient: clients.publicClient,
        walletClient: clients.walletClient,
        airdropAddress,
        recipientAddress,
      });

      await clients.publicClient.waitForTransactionReceipt({ hash });

      await recordCampaignWithdraw(env, {
        airdropAddress,
        chainId: env.chainId,
        recipientAddress,
        txHash: hash,
      });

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

  app.post('/extend', async (c) => {
    const authError = checkIssueApiAuth(c, env);
    if (authError) return authError;

    let body: ExtendRequestBody;
    try {
      body = await c.req.json<ExtendRequestBody>();
    } catch {
      return c.json({ error: 'Invalid JSON body' }, 400);
    }

    const airdropRaw = body.airdropAddress;
    if (!airdropRaw || !isAddress(airdropRaw)) {
      return c.json({ error: 'Invalid airdropAddress' }, 400);
    }

    const extendDays = body.extendDays ?? 30;
    const airdropAddress = getAddress(airdropRaw) as Address;

    try {
      const existing = await getCampaignWithdrawRecord(env, airdropAddress);
      if (existing.hasWithdrawn) {
        throw new Error('Cannot extend the claim window after remaining tokens were withdrawn.');
      }

      const { hash, newEndTime } = await extendAirdropClaimWindow({
        publicClient: clients.publicClient,
        walletClient: clients.walletClient,
        airdropAddress,
        extendDays,
      });

      await clients.publicClient.waitForTransactionReceipt({ hash });

      await recordCampaignClaimWindowExtend(env, {
        airdropAddress,
        newEndTime,
        txHash: hash,
      });

      return c.json({
        txHash: hash,
        airdropAddress,
        newEndTime,
        extendDays,
        adminAddress: clients.adminAddress,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Extend claim window failed';
      return c.json({ error: message }, 400);
    }
  });

  app.post('/pause', async (c) => {
    const authError = checkIssueApiAuth(c, env);
    if (authError) return authError;

    let body: PauseRequestBody;
    try {
      body = await c.req.json<PauseRequestBody>();
    } catch {
      return c.json({ error: 'Invalid JSON body' }, 400);
    }

    const airdropRaw = body.airdropAddress;
    if (!airdropRaw || !isAddress(airdropRaw)) {
      return c.json({ error: 'Invalid airdropAddress' }, 400);
    }
    if (typeof body.paused !== 'boolean') {
      return c.json({ error: 'paused must be a boolean' }, 400);
    }

    const airdropAddress = getAddress(airdropRaw) as Address;

    try {
      const hash = await setAirdropClaimsPaused({
        publicClient: clients.publicClient,
        walletClient: clients.walletClient,
        airdropAddress,
        paused: body.paused,
      });

      await clients.publicClient.waitForTransactionReceipt({ hash });

      return c.json({
        txHash: hash,
        airdropAddress,
        paused: body.paused,
        adminAddress: clients.adminAddress,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Pause claims failed';
      return c.json({ error: message }, 400);
    }
  });

  return app;
}
