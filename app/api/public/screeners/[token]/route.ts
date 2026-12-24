import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { scoreFit, toPublic, validateSubmission } from '@/modules/recruitment/domain/screener';
import type { ScreenerQuestion } from '@/modules/recruitment/types/recruitment.types';

/** Open to anyone with the link; the token is the key. Never cached. */
export const dynamic = 'force-dynamic';

async function openScreener(token: string) {
  if (!hasAdminSupabase() || !/^[a-f0-9]{32}$/.test(token)) return null;
  const { data } = await createAdminSupabaseClient()
    .from('study_screeners')
    .select('id, project_id, study_id, intro, consent_text, questions, status')
    .eq('token', token)
    .maybeSingle();
  return data && data.status === 'open' ? data : null;
}

export async function GET(_request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const screener = await openScreener(token);
  if (!screener) return NextResponse.json({ error: 'This form is closed.' }, { status: 404 });
  return NextResponse.json(
    toPublic({
      intro: screener.intro,
      consentText: screener.consent_text,
      questions: screener.questions as ScreenerQuestion[],
    }),
  );
}

export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const screener = await openScreener(token);
  if (!screener) return NextResponse.json({ error: 'This form is closed.' }, { status: 404 });

  const body = await request.json().catch(() => null);
  // A field real people never see; bots fill it in. Pretend it worked.
  if (body && typeof body === 'object' && (body as Record<string, unknown>).website) {
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  const questions = screener.questions as ScreenerQuestion[];
  const parsed = validateSubmission(body, questions);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const { error } = await createAdminSupabaseClient()
    .from('screener_responses')
    .insert({
      project_id: screener.project_id,
      study_id: screener.study_id,
      screener_id: screener.id,
      name: parsed.name,
      email: parsed.email,
      answers: parsed.answers,
      fit: scoreFit(questions, parsed.answers),
    });
  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'You have already applied with this email.' },
        { status: 409 },
      );
    }
    if (error.message.includes('screener_full')) {
      return NextResponse.json(
        { error: 'This form is no longer accepting applications.' },
        { status: 409 },
      );
    }
    console.error('[screener] could not save an application', error.code);
    return NextResponse.json(
      { error: 'Could not send your application. Please try again.' },
      { status: 502 },
    );
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
