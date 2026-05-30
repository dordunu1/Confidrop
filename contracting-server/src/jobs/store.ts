import { randomUUID } from 'node:crypto';
import type { IssueJob, IssueJobInput, IssueRowStatus } from '../env.js';

export class IssueJobStore {
  private jobs = new Map<string, IssueJob>();

  create(input: IssueJobInput): IssueJob {
    const job: IssueJob = {
      id: randomUUID(),
      status: 'queued',
      input,
      currentIndex: 0,
      doneCount: 0,
      rowStatuses: input.recipients.map(() => 'pending' as IssueRowStatus),
      issued: [],
      error: null,
      createdAt: Date.now(),
    };
    this.jobs.set(job.id, job);
    return job;
  }

  get(id: string): IssueJob | undefined {
    return this.jobs.get(id);
  }

  update(id: string, patch: Partial<IssueJob>): IssueJob | undefined {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    Object.assign(job, patch);
    return job;
  }

  updateRow(id: string, index: number, status: IssueRowStatus): IssueJob | undefined {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    if (index >= 0 && index < job.rowStatuses.length) {
      job.rowStatuses[index] = status;
      job.currentIndex = index;
    }
    return job;
  }
}

export const jobStore = new IssueJobStore();

export function jobToResponse(job: IssueJob) {
  return {
    jobId: job.id,
    status: job.status,
    currentIndex: job.currentIndex,
    total: job.input.recipients.length,
    doneCount: job.doneCount,
    rows: job.input.recipients.map((r, i) => ({
      address: r.address,
      status: job.rowStatuses[i] ?? 'pending',
    })),
    issued: job.status === 'done' ? job.issued : undefined,
    error: job.error,
  };
}
