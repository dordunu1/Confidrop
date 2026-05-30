import { issueRecipientClaim } from '../tokenops/issueRecipient.js';
import { publishCampaignClaimsServer } from '../supabase/publishClaims.js';
import type { IssueJob, ServerEnv } from '../env.js';
import type { TokenOpsClients } from '../tokenops/clients.js';
import { jobStore } from './store.js';

export async function runIssueJob(
  job: IssueJob,
  env: ServerEnv,
  deps: TokenOpsClients,
): Promise<void> {
  const { airdropAddress, chainId, tokenSymbol, adminAddress, recipients } = job.input;

  jobStore.update(job.id, { status: 'running', currentIndex: 0 });

  const issued: IssueJob['issued'] = [];

  try {
    for (let i = 0; i < recipients.length; i++) {
      const row = recipients[i]!;
      jobStore.updateRow(job.id, i, 'encrypting');

      const claim = await issueRecipientClaim({
        encryptor: deps.encryptor,
        walletClient: deps.walletClient,
        airdropAddress,
        recipient: row.address,
        amount: row.amount,
        amountLabel: row.amountLabel,
      });

      jobStore.updateRow(job.id, i, 'signing');
      jobStore.updateRow(job.id, i, 'done');
      issued.push(claim);
      jobStore.update(job.id, { currentIndex: i, doneCount: i + 1, issued: [...issued] });
    }

    jobStore.update(job.id, { status: 'publishing' });
    await publishCampaignClaimsServer(env, {
      airdropAddress,
      chainId,
      tokenSymbol,
      adminAddress: adminAddress ?? deps.adminAddress,
      claims: issued,
    });

    jobStore.update(job.id, { status: 'done', issued });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Issue failed';
    const failedIndex = job.rowStatuses.findIndex((s) => s !== 'done');
    if (failedIndex >= 0) {
      jobStore.updateRow(job.id, failedIndex, 'error');
    }
    jobStore.update(job.id, { status: 'error', error: msg });
  }
}
