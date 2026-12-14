import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { validateSessionInput, endsAt } from '@/modules/scheduling/domain/session';
import { cancelEvent, moveEvent } from '@/modules/scheduling/server/sessions.server';
import {
  SESSION_COLUMNS,
  scheduleFailure,
  sessionRow,
} from '@/modules/scheduling/server/http.server';

async function load(sessionId: string) {
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { supabase, row: null, signedOut: true };
  const { data } = await supabase
    .from('study_sessions')
    .select(SESSION_COLUMNS)
    .eq('id', sessionId)
    .maybeSingle();
  return { supabase, row: data as Record<string, unknown> | null, signedOut: false };
}

/**
 * Changes a session. PATCH {"action":"reschedule", ...session fields} moves the
 * calendar event; {"action":"done","sourceId"?} marks it done and links the
 * imported meeting.
 */
export async function PATCH(request: Request, ctx: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await ctx.params;
  const { supabase, row, signedOut } = await load(sessionId);
  if (signedOut) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  if (!row) return NextResponse.json({ error: 'Session not found.' }, { status: 404 });
  if (row.status === 'cancelled') {
    return NextResponse.json({ error: 'This session was cancelled.' }, { status: 409 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;

  if (body?.action === 'done') {
    const sourceId = typeof body.sourceId === 'string' && body.sourceId ? body.sourceId : null;
    const { data, error } = await supabase
      .from('study_sessions')
      .update({ status: 'done', source_id: sourceId })
      .eq('id', sessionId)
      .select(SESSION_COLUMNS)
      .single();
    if (error || !data)
      return NextResponse.json({ error: 'Could not update the session.' }, { status: 403 });
    return NextResponse.json({ session: sessionRow(data) });
  }

  if (body?.action !== 'reschedule') {
    return NextResponse.json({ error: 'Unknown change.' }, { status: 400 });
  }
  const parsed = validateSessionInput(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.value;
  try {
    if (typeof row.google_event_id === 'string') {
      await moveEvent(supabase, row.google_event_id, input);
    }
  } catch (e) {
    return scheduleFailure(e, 'move the calendar event');
  }
  const { data, error } = await supabase
    .from('study_sessions')
    .update({
      participant_id: input.participantId,
      title: input.title,
      starts_at: input.startsAt,
      ends_at: endsAt(input.startsAt, input.durationMinutes),
      time_zone: input.timeZone,
      invitee_name: input.inviteeName,
      invitee_email: input.inviteeEmail,
      consent_note: input.consentNote,
    })
    .eq('id', sessionId)
    .select(SESSION_COLUMNS)
    .single();
  if (error || !data)
    return NextResponse.json({ error: 'Could not save the change.' }, { status: 403 });
  return NextResponse.json({ session: sessionRow(data) });
}

/** Cancels a session: the calendar event is removed (Google tells the guest); the row stays as cancelled. */
export async function DELETE(_request: Request, ctx: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await ctx.params;
  const { supabase, row, signedOut } = await load(sessionId);
  if (signedOut) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  if (!row) return NextResponse.json({ error: 'Session not found.' }, { status: 404 });
  try {
    if (typeof row.google_event_id === 'string' && row.status === 'scheduled') {
      await cancelEvent(supabase, row.google_event_id);
    }
  } catch (e) {
    return scheduleFailure(e, 'cancel the calendar event');
  }
  const { data, error } = await supabase
    .from('study_sessions')
    .update({ status: 'cancelled' })
    .eq('id', sessionId)
    .select(SESSION_COLUMNS)
    .single();
  if (error || !data)
    return NextResponse.json({ error: 'Could not cancel the session.' }, { status: 403 });
  return NextResponse.json({ session: sessionRow(data) });
}
