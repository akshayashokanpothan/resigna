import 'server-only';
import { EVENTS, inngest, inngestConfigured } from '@/modules/jobs/inngest.server';
import { hasApiSigningKey } from '@/modules/integrations/server/jwt.server';

/**
 * Who does the work of a run:
 *  - inngest: a background job, so the person can leave the page.
 *  - inline: the open run page asks for one piece of work at a time (no Inngest account set up).
 * Both do the same work through advanceRun(), as the person who started the run.
 */
export const runsInBackground = (): boolean => inngestConfigured() && hasApiSigningKey();

export const runnerName = (): 'inngest' | 'inline' => (runsInBackground() ? 'inngest' : 'inline');

/** Wakes the background worker. Does nothing for an inline run: its page asks for the work. */
export async function wakeRunner(run: { id: string; runner: 'inngest' | 'inline' }): Promise<void> {
  if (run.runner !== 'inngest') return;
  await inngest.send({ name: EVENTS.advanceAgentRun, data: { runId: run.id } });
}
