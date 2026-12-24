import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { emailConfigured, sendEmail } from '@/modules/email/server/send.server';
import { inviteEmail } from '@/modules/recruitment/server/invite-email.server';

/**
 * Emails an applicant an invitation to the study (POST {message?, incentive?}).
 * Replies go to the signed-in researcher. The applicant moves to Invited and is added to the
 * project's panel. The caller must be an editor (RLS decides what they can read and change).
 */
export async function POST(request: Request, ctx: { params: Promise<{ responseId: string }> }) {
  const { responseId } = await ctx.params;
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  const replyTo = typeof claims?.claims?.email === 'string' ? claims.claims.email : undefined;
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  if (!emailConfigured()) {
    return NextResponse.json({ error: 'Email is not set up on this site yet.' }, { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

  const { data: applicant } = await supabase
    .from('screener_responses')
    .select('id, project_id, study_id, name, email, status')
    .eq('id', responseId)
    .maybeSingle();
  if (!applicant) return NextResponse.json({ error: 'Applicant not found.' }, { status: 404 });
  if (!['applied', 'shortlisted', 'invited'].includes(applicant.status)) {
    return NextResponse.json(
      { error: 'This applicant is declined or already booked.' },
      { status: 409 },
    );
  }
  const { data: study } = await supabase
    .from('studies')
    .select('title')
    .eq('id', applicant.study_id)
    .maybeSingle();

  const mail = inviteEmail({
    name: applicant.name,
    studyTitle: study?.title ?? 'our study',
    message: text(body.message, 1000),
    incentive: text(body.incentive, 200),
  });
  const sent = await sendEmail({ to: applicant.email, ...mail, replyTo });
  if (!sent) {
    return NextResponse.json(
      { error: 'Could not send the email. Please try again.' },
      { status: 502 },
    );
  }

  await supabase.from('screener_responses').update({ status: 'invited' }).eq('id', applicant.id);
  // Keep them on the panel as invited. A repeat or the Free cap is not worth failing for.
  await supabase.from('panel_people').insert({
    project_id: applicant.project_id,
    created_by: userId,
    name: applicant.name,
    email: applicant.email,
    contact_status: 'invited',
    last_contacted_at: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true });
}
