import { z } from 'zod';
import { decide, reviewFor } from '@/modules/agent/server/actions.server';
import { agentRoute, runIdOf } from '@/modules/agent/server/route.server';

const Kind = z.enum(['review_evidence', 'review_insights']);
const ids = z.array(z.string().uuid()).max(1000);
const Decision = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('review_evidence'), themeIds: ids, observationIds: ids }),
  z.object({ kind: z.literal('review_insights'), insightIds: ids }),
]);

/** What waits for review at a stop (?step=review_evidence | review_insights). */
export async function GET(request: Request, ctx: { params: Promise<{ runId: string }> }) {
  const { runId } = await ctx.params;
  const step = new URL(request.url).searchParams.get('step');
  return agentRoute('load the review', (supabase) =>
    reviewFor(supabase, runIdOf(runId), Kind.parse(step)),
  );
}

/** A person's decision. Goes through their own session, never R-Agent's token. */
export async function POST(request: Request, ctx: { params: Promise<{ runId: string }> }) {
  const { runId } = await ctx.params;
  return agentRoute('review', async (supabase, userId) => {
    await decide(supabase, userId, runIdOf(runId), Decision.parse(await request.json()));
    return { ok: true };
  });
}
