import { z } from 'zod';
import { MAX_TICKETS } from '@/modules/agent/domain/run.domain';
import { decide, reviewFor } from '@/modules/agent/server/actions.server';
import { agentRoute, runIdOf } from '@/modules/agent/server/route.server';

/** Tickets are made one after another in Linear, so this can take a while. */
export const maxDuration = 60;

const Kind = z.enum(['review_evidence', 'review_insights', 'review_tickets']);
const ids = z.array(z.string().uuid()).max(1000);
const Decision = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('review_evidence'), themeIds: ids, observationIds: ids }),
  z.object({ kind: z.literal('review_insights'), insightIds: ids }),
  z.object({
    kind: z.literal('review_tickets'),
    teamId: z.string().max(100),
    includeQuotes: z.boolean(),
    tickets: z
      .array(
        z.object({
          insightId: z.string().uuid(),
          title: z.string().max(300),
          body: z.string().max(20_000),
        }),
      )
      .max(MAX_TICKETS),
  }),
]);

/** What waits for review at a stop (?step=review_evidence | review_insights | review_tickets). */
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
