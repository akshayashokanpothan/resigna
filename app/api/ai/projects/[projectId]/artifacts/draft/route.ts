import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isDraftArtifactType, runArtifactDraft } from '@/modules/ai/server/artifact-draft.server';
import { streamRun } from '@/modules/ai/server/stream';

export const maxDuration = 120;

/**
 * Drafts a journey map, report, summary or opportunity map from a project's
 * accepted insights and opportunities (POST {"type": …}) and streams each
 * step as it happens. Nothing is saved until the researcher saves the draft.
 * The caller must be able to see the project (RLS); every guard runs in the
 * pipeline.
 */
export async function POST(request: Request, ctx: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await ctx.params;
  const body = (await request.json().catch(() => null)) as { type?: unknown } | null;
  if (!isDraftArtifactType(body?.type)) {
    return NextResponse.json({ error: 'Pick what to draft.' }, { status: 400 });
  }
  const type = body.type;
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  return streamRun(
    (onStep) => runArtifactDraft(supabase, { projectId, userId, type, onStep }),
    'Could not draft it. Please try again.',
    `artifact-draft ${type} ${projectId}`,
  );
}
