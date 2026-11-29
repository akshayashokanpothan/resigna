import 'server-only';
import { NonRetriableError } from 'inngest';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { runExtractSourceJob } from '@/modules/research/extraction/run-extraction.server';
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

export const functions = [extractSourceFunction];
