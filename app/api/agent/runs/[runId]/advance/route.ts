import { RunError } from '@/modules/agent/server/db.server';
import { agentRoute, runIdOf } from '@/modules/agent/server/route.server';
import { advanceRun, loadRun } from '@/modules/agent/server/run.server';

/** One AI call and its one repair try, at 105 s each. */
export const maxDuration = 300;

/**
 * Does the run's next piece of work, for the open run page when there is no background worker.
 * The work goes through the starter's access; the caller only has to be an editor.
 */
export async function POST(_request: Request, ctx: { params: Promise<{ runId: string }> }) {
  const { runId } = await ctx.params;
  return agentRoute('advance', async (supabase) => {
    const run = await loadRun(supabase, runIdOf(runId));
    if (!run) throw new RunError('Run not found.', 404);
    const { data } = await supabase.rpc('is_project_editor', { p_project_id: run.projectId });
    if (data !== true) throw new RunError('Only editors of this project can continue a run.', 403);
    if (!run.startedBy) throw new RunError('The person who started this run is gone.', 409);
    return { state: await advanceRun({ runId: run.id, starter: run.startedBy, record: supabase }) };
  });
}
