import { z } from 'zod';
import { startRun } from '@/modules/agent/server/actions.server';
import { agentRoute } from '@/modules/agent/server/route.server';

const Body = z.object({
  projectId: z.string().uuid(),
  studyId: z.string().uuid(),
  chorus: z.boolean().optional(),
  tickets: z.boolean().optional(),
});

/** Starts "Prepare findings" on a study, in the caller's name. */
export async function POST(request: Request) {
  return agentRoute('start', async (supabase, userId) => ({
    runId: await startRun(supabase, userId, Body.parse(await request.json())),
  }));
}
