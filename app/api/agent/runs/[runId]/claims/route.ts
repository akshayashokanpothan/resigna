import { z } from 'zod';
import { answerClaim } from '@/modules/agent/server/claims.server';
import { agentRoute, runIdOf } from '@/modules/agent/server/route.server';

const Body = z.object({ insightId: z.string().uuid(), use: z.boolean() });

/** A person takes the suggested wording of a finding, or keeps their own. */
export async function POST(request: Request, ctx: { params: Promise<{ runId: string }> }) {
  const { runId } = await ctx.params;
  return agentRoute('answer a claim', async (supabase) => {
    const { insightId, use } = Body.parse(await request.json());
    await answerClaim(supabase, runIdOf(runId), insightId, use);
    return { ok: true };
  });
}
