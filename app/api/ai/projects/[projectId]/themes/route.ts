import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { streamRun } from '@/modules/ai/server/stream';
import { runThemeSuggestions } from '@/modules/ai/server/themes.server';

export const maxDuration = 120;

/**
 * Suggests themes for a project's unsorted observations (POST) and streams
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
    (onStep) => runThemeSuggestions(supabase, { projectId, userId, onStep }),
    'Could not suggest themes. Please try again.',
    `themes ${projectId}`,
  );
}
