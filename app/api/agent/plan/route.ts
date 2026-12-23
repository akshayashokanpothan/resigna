import { z } from 'zod';
import { planRun } from '@/modules/agent/server/plan.server';
import { agentRoute } from '@/modules/agent/server/route.server';

/** What a run would do for a study (?project=…&study=…). Reads only. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  return agentRoute('plan', (supabase) =>
    planRun(
      supabase,
      z.string().uuid().parse(url.searchParams.get('project')),
      z.string().uuid().parse(url.searchParams.get('study')),
    ),
  );
}
