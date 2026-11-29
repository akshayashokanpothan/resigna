import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { AIRunError, type AIRunErrorCode } from '@/modules/ai/server/pipeline';
import { runThemeSuggestions } from '@/modules/ai/server/themes.server';

export const maxDuration = 120;

const STATUS: Record<AIRunErrorCode, number> = {
  ai_disabled: 403,
  cap_reached: 402,
  invalid_input: 422,
  ineligible_evidence: 422,
  invalid_output: 502,
  uncited_evidence: 502,
  provider_failed: 503,
};

/**
 * Suggests themes for a project's unsorted observations (POST). The caller
 * must be able to see the project (RLS); every guard runs in the pipeline.
 */
export async function POST(_request: Request, ctx: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await ctx.params;
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  try {
    const result = await runThemeSuggestions(supabase, { projectId, userId });
    return NextResponse.json({ result });
  } catch (e) {
    if (e instanceof AIRunError) {
      return NextResponse.json(
        {
          error:
            e.code === 'invalid_output' || e.code === 'uncited_evidence'
              ? 'The AI’s answer couldn’t be checked, so nothing was saved. Try again.'
              : e.message,
          code: e.code,
        },
        { status: STATUS[e.code] },
      );
    }
    console.error('[ai] theme suggestions failed', projectId, e);
    return NextResponse.json(
      { error: 'Could not suggest themes. Please try again.' },
      { status: 500 },
    );
  }
}
