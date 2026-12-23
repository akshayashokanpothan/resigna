import 'server-only';
import { NonRetriableError } from 'inngest';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { runExtractSourceJob } from '@/modules/research/extraction/run-extraction.server';
import { advanceRun, failRun, loadStarter } from '@/modules/agent/server/run.server';
import { EVENTS, inngest } from './inngest.server';

/** Reads a source's text and segments it. One run per job id. */
export const extractSourceFunction = inngest.createFunction(
  {
    id: 'extract-source',
    name: 'Extract source text',
    triggers: [{ event: EVENTS.extractSource }],
    retries: 3,
    idempotency: 'event.data.jobId',
    concurrency: { limit: 5 },
  },
  async ({ event, step }) => {
    const jobId = (event.data as { jobId?: string }).jobId;
    if (!jobId) throw new NonRetriableError('extract-source needs a jobId');
    const outcome = await step.run('extract', () =>
      runExtractSourceJob(createAdminSupabaseClient(), jobId),
    );
    if (outcome.status === 'failed' && outcome.retryable) {
      // Let Inngest retry; the job row already says what happened.
      throw new Error(outcome.error);
    }
    return outcome;
  },
);

/** Far more pieces of work than any run has; stops a loop that never ends. */
const MAX_UNITS = 400;

/**
 * Works through an R-Agent run until it needs a person or ends. Each piece of work is its own step,
 * so a retry repeats one piece, not the run. A run that waits for a person holds nothing open here:
 * the review wakes a new job. The admin client only looks up who started the run; the work itself
 * goes through that person's access.
 */
export const advanceAgentRunFunction = inngest.createFunction(
  {
    id: 'advance-agent-run',
    name: 'Work on an R-Agent run',
    triggers: [{ event: EVENTS.advanceAgentRun }],
    retries: 2,
    concurrency: { limit: 1, key: 'event.data.runId' },
    onFailure: async ({ event }) => {
      const runId = (event.data.event.data as { runId?: string }).runId;
      if (runId) await failRun(createAdminSupabaseClient(), runId);
    },
  },
  async ({ event, step }) => {
    const runId = (event.data as { runId?: string }).runId;
    if (!runId) throw new NonRetriableError('advance-agent-run needs a runId');
    for (let i = 0; i < MAX_UNITS; i++) {
      const state = await step.run(`work-${i}`, async () => {
        const admin = createAdminSupabaseClient();
        const starter = await loadStarter(admin, runId);
        return starter ? advanceRun({ runId, starter, record: admin }) : 'ended';
      });
      if (state === 'busy') await step.sleep(`wait-${i}`, '20s');
      else if (state !== 'continue') return { state };
    }
    throw new NonRetriableError('the run did not end');
  },
);

export const functions = [extractSourceFunction, advanceAgentRunFunction];
