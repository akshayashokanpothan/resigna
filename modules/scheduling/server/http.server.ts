import 'server-only';
import { NextResponse } from 'next/server';
import {
  ReconnectError,
  NotConfiguredError,
} from '@/modules/integrations/meetings/meetings.server';
import { CalendarAccessError } from './sessions.server';
import { endsAt } from '../domain/session';

/** A session row as the browser sees it. */
export function sessionRow(r: Record<string, unknown>) {
  return {
    id: r.id,
    projectId: r.project_id,
    studyId: r.study_id,
    participantId: r.participant_id ?? null,
    title: r.title,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    timeZone: r.time_zone,
    inviteeName: r.invitee_name ?? null,
    inviteeEmail: r.invitee_email,
    consentNote: r.consent_note,
    status: r.status,
    meetUrl: r.meet_url ?? null,
    sourceId: r.source_id ?? null,
    createdAt: r.created_at,
  };
}

export const SESSION_COLUMNS =
  'id, project_id, study_id, participant_id, title, starts_at, ends_at, time_zone, invitee_name, invitee_email, consent_note, status, google_event_id, meet_url, source_id, created_at';

export { endsAt };

/** Calendar errors as answers people can act on. */
export function scheduleFailure(error: unknown, what: string) {
  if (error instanceof CalendarAccessError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: 409 });
  }
  if (error instanceof ReconnectError) {
    return NextResponse.json(
      {
        error: `${error.message} Reconnect Google in Settings → Integrations.`,
        code: 'needs_calendar',
      },
      { status: 409 },
    );
  }
  if (error instanceof NotConfiguredError) {
    return NextResponse.json({ error: error.message, code: 'not_configured' }, { status: 503 });
  }
  console.error(`[sessions] ${what}`, error);
  return NextResponse.json({ error: `Could not ${what}. Please try again.` }, { status: 502 });
}
