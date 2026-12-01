import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { streamRun } from '@/modules/ai/server/stream';
import { runPersonaDraft } from '@/modules/ai/server/persona.server';

export const maxDuration = 120;

/**
 * Drafts a persona from a project’s accepted insights (POST) and streams each
 * step as it happens. Nothing is saved until the researcher saves the draft.
 * The caller must be able to see the project (RLS); every guard runs in the
 * pipeline.
 */
export async function POST(_request: Request, ctx: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await ctx.params;
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  return streamRun(
    (onStep) => runPersonaDraft(supabase, { projectId, userId, onStep }),
    'Could not draft a persona. Please try again.',
    `persona ${projectId}`,
  );
}
