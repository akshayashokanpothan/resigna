import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { streamRun } from '@/modules/ai/server/stream';
import { runSuggestions } from '@/modules/ai/server/suggestions.server';

/** A long transcript can take several model calls. Inngest takes these over later. */
export const maxDuration = 300;

const body = z.object({ kind: z.enum(['evidence', 'observations', 'tags']) });

/**
 * Runs one kind of AI suggestion on a source (POST {kind}) and streams each
 * step as it happens (see streamRun). The caller must be able to see the
 * source (RLS); every guard runs in the pipeline.
 */
export async function POST(request: Request, ctx: { params: Promise<{ sourceId: string }> }) {
  const { sourceId } = await ctx.params;
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'Unknown suggestion kind.' }, { status: 400 });

  return streamRun(
    (onStep) => runSuggestions(supabase, { sourceId, userId, kind: parsed.data.kind, onStep }),
    'Could not run AI suggestions. Please try again.',
    `suggestions ${sourceId}`,
  );
}
