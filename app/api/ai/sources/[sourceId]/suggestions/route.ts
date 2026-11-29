import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { AIRunError, type AIRunErrorCode } from '@/modules/ai/server/pipeline';
import { runSuggestions } from '@/modules/ai/server/suggestions.server';

/** A long transcript can take several model calls. Inngest takes these over later. */
export const maxDuration = 300;

const body = z.object({ kind: z.enum(['evidence', 'observations', 'tags']) });

const STATUS: Record<AIRunErrorCode, number> = {
  ai_disabled: 403,
  cap_reached: 402,
  invalid_input: 422,
  ineligible_evidence: 422,
  invalid_output: 502,
  uncited_evidence: 502,
  provider_failed: 503,
};

const MESSAGE: Partial<Record<AIRunErrorCode, string>> = {
  invalid_output:
    'The AI’s answer didn’t have the expected shape, so nothing was saved. Try again.',
  uncited_evidence: 'The AI cited something it wasn’t given, so nothing was saved. Try again.',
};

/**
 * Runs one kind of AI suggestion on a source (POST {kind}). The caller must
 * be able to see the source (RLS); every guard runs in the pipeline.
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

  try {
    const result = await runSuggestions(supabase, { sourceId, userId, kind: parsed.data.kind });
    return NextResponse.json({ result });
  } catch (e) {
    if (e instanceof AIRunError) {
      return NextResponse.json(
        { error: MESSAGE[e.code] ?? e.message, code: e.code },
        { status: STATUS[e.code] },
      );
    }
    console.error('[ai] suggestions failed', sourceId, e);
    return NextResponse.json(
      { error: 'Could not run AI suggestions. Please try again.' },
      { status: 500 },
    );
  }
}
