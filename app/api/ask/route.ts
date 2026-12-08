import { NextResponse } from 'next/server';
import { z } from 'zod/v4';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { runAsk } from '@/modules/ai/server/ask.server';
import { AIRunError } from '@/modules/ai/server/pipeline';

export const maxDuration = 120;

const body = z.object({
  workspaceId: z.string().uuid(),
  question: z.string().min(1).max(1000),
  scope: z.enum(['project', 'study', 'workspace']).default('project'),
  projectId: z.string().uuid().nullable().default(null),
  studyId: z.string().uuid().nullable().default(null),
  threadId: z.string().uuid().nullable().default(null),
});

/** Ask your research (POST): a cited answer, or "not enough evidence". RLS decides what the caller can read. */
export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'That question could not be read.' }, { status: 400 });

  try {
    const result = await runAsk(supabase, { userId, ...parsed.data });
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof AIRunError)
      return NextResponse.json({ error: e.message, code: e.code }, { status: 422 });
    console.error('[ask] failed', e);
    return NextResponse.json(
      { error: 'Could not answer just now. Please try again.' },
      { status: 500 },
    );
  }
}
