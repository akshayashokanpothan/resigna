import { NextResponse, type NextRequest } from 'next/server';
import {
  failure,
  ownConnection,
  signedIn,
  unauthorized,
} from '@/modules/integrations/meetings/http.server';
import { GOOGLE_CALENDAR_SCOPE, PROVIDERS } from '@/modules/integrations/meetings/providers';
import {
  accessToken,
  listMeetings,
  listUpcomingGoogle,
  ReconnectError,
} from '@/modules/integrations/meetings/meetings.server';
import { processScheduled } from '@/modules/integrations/meetings/scheduled.server';
import { isMeetingProvider } from '@/modules/integrations/meetings/providers';

export const maxDuration = 60;

/**
 * GET /api/integrations/meetings/connections/:id/meetings?projectId=
 * Meetings from the last 30 days, newest first, with whether each is already a
 * source in the project.
 */
export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ connectionId: string }> },
) {
  const { connectionId } = await ctx.params;
  const { supabase, userId } = await signedIn();
  if (!userId) return unauthorized();
  const connection = await ownConnection(supabase, connectionId);
  if (!connection || !isMeetingProvider(connection.provider)) {
    return NextResponse.json({ error: 'Connection not found.' }, { status: 404 });
  }
  const meeting = { ...connection, provider: connection.provider };
  const projectId = request.nextUrl.searchParams.get('projectId');
  try {
    // Meetings scheduled earlier that have since ended are imported first (best effort).
    if (meeting.provider === 'google') {
      await processScheduled(supabase, meeting).catch((e) => {
        if (e instanceof ReconnectError) throw e;
        console.error('[meetings] scheduled imports', e);
      });
    }
    const token = await accessToken(supabase, connection);
    const meetings = await listMeetings(meeting.provider, token);
    // Upcoming Google Meet calls need the calendar permission (added 14 Dec 2026).
    let upcoming: {
      eventId: string;
      title: string;
      startsAt: string;
      endsAt: string;
      scheduledId: string | null;
    }[] = [];
    let needsCalendar = false;
    if (meeting.provider === 'google') {
      const { data: scopes } = await supabase
        .from('meeting_connections')
        .select('scopes')
        .eq('id', connectionId)
        .maybeSingle();
      needsCalendar = !((scopes?.scopes as string[] | undefined) ?? []).includes(
        GOOGLE_CALENDAR_SCOPE,
      );
      if (!needsCalendar) {
        try {
          const events = await listUpcomingGoogle(token);
          const { data: waiting } = projectId
            ? await supabase
                .from('scheduled_meeting_imports')
                .select('id, event_id')
                .eq('connection_id', connectionId)
                .eq('project_id', projectId)
                .eq('status', 'waiting')
            : { data: [] };
          const scheduled = new Map(
            (waiting ?? []).map((r) => [r.event_id as string, r.id as string]),
          );
          upcoming = events.map((e) => ({ ...e, scheduledId: scheduled.get(e.eventId) ?? null }));
        } catch (e) {
          if (e instanceof ReconnectError) throw e;
          // Google refused the calendar: ask for the permission again.
          needsCalendar = true;
        }
      }
    }
    let imported = new Map<string, string>();
    if (projectId && meetings.length) {
      const { data } = await supabase
        .from('research_sources')
        .select('id, external_id')
        .eq('project_id', projectId)
        .eq('external_provider', PROVIDERS[connection.provider].sourceProvider)
        .in(
          'external_id',
          meetings.map((m) => m.externalId),
        );
      imported = new Map((data ?? []).map((r) => [r.external_id as string, r.id as string]));
    }
    return NextResponse.json({
      upcoming,
      needsCalendar,
      meetings: meetings.map((m) => ({
        externalId: m.externalId,
        title: m.title,
        startedAt: m.startedAt,
        durationMinutes: m.durationMinutes,
        transcript: m.transcript,
        sourceId: imported.get(m.externalId) ?? null,
      })),
    });
  } catch (e) {
    return failure(e, 'list meetings');
  }
}
