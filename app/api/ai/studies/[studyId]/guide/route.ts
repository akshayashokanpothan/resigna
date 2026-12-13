import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isPlanMethod, runStudyGuide } from '@/modules/ai/server/study-guide.server';
import { streamRun } from '@/modules/ai/server/stream';

export const maxDuration = 120;

/**
 * Drafts an interview guide, test script or survey for a study
 * (POST {"method", "participantGroups", "sessionMinutes"}) and streams each
 * step as it happens. Nothing is saved until the researcher applies the
 * draft. The caller must be able to see the study (RLS); every guard runs in
 * the pipeline.
 */
export async function POST(request: Request, ctx: { params: Promise<{ studyId: string }> }) {
  const { studyId } = await ctx.params;
  const body = (await request.json().catch(() => null)) as {
    method?: unknown;
    participantGroups?: unknown;
    sessionMinutes?: unknown;
  } | null;
  if (!isPlanMethod(body?.method)) {
    return NextResponse.json({ error: 'Pick a method first.' }, { status: 400 });
  }
  const method = body.method;
  const groups = Array.isArray(body?.participantGroups)
    ? body.participantGroups.filter((g): g is string => typeof g === 'string' && g.trim() !== '')
    : [];
  const minutes =
    typeof body?.sessionMinutes === 'number' && Number.isFinite(body.sessionMinutes)
      ? Math.min(Math.max(Math.round(body.sessionMinutes), 5), 240)
      : 45;
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  return streamRun(
    (onStep) =>
      runStudyGuide(supabase, {
        studyId,
        userId,
        method,
        participantGroups: groups,
        sessionMinutes: minutes,
        onStep,
      }),
    'Could not write the guide. Please try again.',
    `study-guide ${studyId}`,
  );
}
