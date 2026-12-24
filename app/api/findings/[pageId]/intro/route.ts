import { z } from 'zod';
import { introForPage } from '@/modules/agent/server/actions.server';
import { agentRoute } from '@/modules/agent/server/route.server';

export const maxDuration = 120;

const Body = z.object({ insightIds: z.array(z.string().uuid()).min(1).max(30) });

/** Writes the introduction of a run's findings page again. Saves nothing: the editor does. */
export async function POST(request: Request, ctx: { params: Promise<{ pageId: string }> }) {
  const { pageId } = await ctx.params;
  return agentRoute('write the introduction', async (supabase, userId) => {
    const { insightIds } = Body.parse(await request.json());
    return introForPage(supabase, userId, z.string().uuid().parse(pageId), insightIds);
  });
}
