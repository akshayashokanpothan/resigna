import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { must, rows, RunError } from './db.server';
import { openRun } from './actions.server';

/**
 * What a person decided about a finding that says more than its quotes. Runs with their own
 * session: R-Agent's token can't change an accepted insight.
 */
export async function answerClaim(
  supabase: SupabaseClient,
  runId: string,
  insightId: string,
  use: boolean,
): Promise<void> {
  const run = await openRun(supabase, runId);
  const claim = run.claims.find((c) => c.insightId === insightId);
  if (!claim || claim.status !== 'open') {
    throw new RunError('This was already answered. Reload the page.', 409);
  }
  if (use) {
    const changed = await rows(
      supabase
        .from('insights')
        .update({ statement: claim.suggestion })
        .eq('id', insightId)
        .eq('project_id', run.projectId)
        .eq('validation_status', 'accepted')
        // Someone may have edited it since the check: their words are not replaced.
        .eq('statement', claim.statement)
        .select('id'),
      'change the wording',
    );
    if (changed.length === 0) {
      throw new RunError('This insight was changed after the check, so it was left alone.', 409);
    }
  }
  const claims = run.claims.map((c) =>
    c.insightId === insightId ? { ...c, status: use ? ('used' as const) : ('kept' as const) } : c,
  );
  await must(supabase.from('agent_runs').update({ claims }).eq('id', runId), 'save the answer');
}
