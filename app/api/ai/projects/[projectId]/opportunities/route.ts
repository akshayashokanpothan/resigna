import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { streamRun } from '@/modules/ai/server/stream';
import { runOpportunitySuggestions } from '@/modules/ai/server/opportunities.server';

export const maxDuration = 120;

/**
 * Suggests "How might we" opportunities from a project's accepted insights (POST) and streams
 * each step as it happens. The caller must be able to see the project (RLS);
 * every guard runs in the pipeline.
 */
export async function POST(_request: Request, ctx: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await ctx.params;
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  return streamRun(
    (onStep) => runOpportunitySuggestions(supabase, { projectId, userId, onStep }),
    'Could not suggest opportunities. Please try again.',
    `opportunities ${projectId}`,
  );
}
