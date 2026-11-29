import { serve } from 'inngest/next';
import { functions } from '@/modules/jobs/functions.server';
import { inngest } from '@/modules/jobs/inngest.server';

/** Inngest calls this endpoint to run background jobs (see modules/jobs/README.md). */
export const maxDuration = 300;

export const { GET, POST, PUT } = serve({ client: inngest, functions });
