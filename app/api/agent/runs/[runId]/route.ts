import { z } from 'zod';
import { changeRun } from '@/modules/agent/server/actions.server';
import { agentRoute, runIdOf } from '@/modules/agent/server/route.server';

const Body = z.object({ action: z.enum(['pause', 'resume', 'finish', 'stop', 'retry']) });

/** Pause, continue, finish with rules, stop or retry a run. */
export async function PATCH(request: Request, ctx: { params: Promise<{ runId: string }> }) {
  const { runId } = await ctx.params;
  return agentRoute('change', async (supabase, userId) => {
    const { action } = Body.parse(await request.json());
    await changeRun(supabase, userId, runIdOf(runId), action);
    return { ok: true };
  });
}
