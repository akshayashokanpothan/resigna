import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { validateSessionInput, endsAt } from '@/modules/scheduling/domain/session';
import { cancelEvent, createEvent } from '@/modules/scheduling/server/sessions.server';
import {
  SESSION_COLUMNS,
  scheduleFailure,
  sessionRow,
} from '@/modules/scheduling/server/http.server';

/**
 * Schedules a research session for a study (POST the session fields).
 * Creates the Google Calendar event with a Meet link (Google emails the
 * invite), then saves the session. The caller must be an editor (RLS).
 */
export async function POST(request: Request, ctx: { params: Promise<{ studyId: string }> }) {
  const { studyId } = await ctx.params;
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  const parsed = validateSessionInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.value;

  const { data: study } = await supabase
    .from('studies')
    .select('id, project_id')
    .eq('id', studyId)
    .maybeSingle();
  if (!study) return NextResponse.json({ error: 'Study not found.' }, { status: 404 });

  let created;
  try {
    created = await createEvent(supabase, input);
  } catch (e) {
    return scheduleFailure(e, 'create the calendar event');
  }

  const { data, error } = await supabase
    .from('study_sessions')
    .insert({
      project_id: study.project_id,
      study_id: studyId,
      participant_id: input.participantId,
      title: input.title,
      starts_at: input.startsAt,
      ends_at: endsAt(input.startsAt, input.durationMinutes),
      time_zone: input.timeZone,
      invitee_name: input.inviteeName,
      invitee_email: input.inviteeEmail,
      consent_note: input.consentNote,
      google_event_id: created.eventId,
      meet_url: created.meetUrl,
      connection_id: created.connectionId,
      created_by: userId,
    })
    .select(SESSION_COLUMNS)
    .single();
  if (error || !data) {
    // Do not leave an invite behind for a session Resigna could not save.
    await cancelEvent(supabase, created.eventId).catch(() => undefined);
    return NextResponse.json({ error: 'Could not save the session.' }, { status: 403 });
  }
  return NextResponse.json({ session: sessionRow(data) }, { status: 201 });
}
