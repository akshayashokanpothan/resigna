import { NextResponse } from 'next/server';
import { z } from 'zod/v4';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { saveAskFeedback } from '@/modules/ai/server/ask.server';

const body = z.object({
  feedback: z.enum(['up', 'down']).nullable(),
  wrongCitation: z.boolean().default(false),
});

/** Thumbs up or down on an answer (POST). RLS lets only the person who asked change it. */
export async function POST(request: Request, ctx: { params: Promise<{ messageId: string }> }) {
  const { messageId } = await ctx.params;
  if (!z.string().uuid().safeParse(messageId).success)
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub)
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid feedback.' }, { status: 400 });
  try {
    await saveAskFeedback(supabase, { messageId, ...parsed.data });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[ask] feedback failed', e);
    return NextResponse.json({ error: 'Could not save feedback.' }, { status: 500 });
  }
}
