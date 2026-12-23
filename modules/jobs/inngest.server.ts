import 'server-only';
import { Inngest } from 'inngest';

/**
 * The Inngest client (decision AI2, 29 Nov 2026). Inngest calls back into
 * /api/inngest to run each function, with retries and a run log.
 *
 * Configuration (Vercel env): INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY from
 * the Inngest dashboard, plus SUPABASE_SECRET_KEY so jobs can run without a
 * signed-in user. For local development run `npx inngest-cli dev` and set
 * INNGEST_DEV=1.
 */
export const inngest = new Inngest({ id: 'resigna' });

export const EVENTS = {
  extractSource: 'research/source.extract',
  advanceAgentRun: 'agent/run.advance',
} as const;

/** True when jobs should go to Inngest rather than run inline in the request. */
export function inngestConfigured(): boolean {
  const hasInngest = Boolean(process.env.INNGEST_EVENT_KEY) || Boolean(process.env.INNGEST_DEV);
  return hasInngest && Boolean(process.env.SUPABASE_SECRET_KEY);
}
