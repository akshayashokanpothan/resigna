import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  failure,
  ownConnection,
  signedIn,
  unauthorized,
} from '@/modules/integrations/meetings/http.server';
import { accessToken, listUpcomingGoogle } from '@/modules/integrations/meetings/meetings.server';

export const maxDuration = 60;

const Body = z.object({
  projectId: z.string().uuid(),
  studyId: z.string().uuid(),
  eventIds: z.array(z.string().min(1).max(500)).min(1).max(20),
});

/**
 * POST /api/integrations/meetings/connections/:id/schedule { projectId, studyId, eventIds }
 * Schedules upcoming Google Meet calls to be imported once they are over. The
 * events are read from Google again, so only real upcoming calls are saved.
 */
export async function POST(request: Request, ctx: { params: Promise<{ connectionId: string }> }) {
  const { connectionId } = await ctx.params;
  const { supabase, userId } = await signedIn();
  if (!userId) return unauthorized();
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Choose a study and up to 20 meetings.' }, { status: 400 });
  }
  const connection = await ownConnection(supabase, connectionId);
  if (!connection || connection.provider !== 'google') {
    return NextResponse.json({ error: 'Connection not found.' }, { status: 404 });
  }
  try {
    const token = await accessToken(supabase, connection);
    const wanted = new Set(parsed.data.eventIds);
    const events = (await listUpcomingGoogle(token)).filter((e) => wanted.has(e.eventId));
    if (events.length === 0) {
      return NextResponse.json(
        { error: 'Those meetings are no longer on your calendar.' },
        { status: 404 },
      );
    }
    const { error } = await supabase.from('scheduled_meeting_imports').upsert(
      events.map((e) => ({
        connection_id: connectionId,
        user_id: userId,
        project_id: parsed.data.projectId,
        study_id: parsed.data.studyId,
        event_id: e.eventId,
        title: e.title,
        starts_at: e.startsAt,
        ends_at: e.endsAt,
        status: 'waiting',
        last_error: null,
      })),
      { onConflict: 'connection_id,project_id,event_id' },
    );
    if (error) throw new Error(error.message);
    return NextResponse.json({ scheduled: events.length });
  } catch (e) {
    return failure(e, 'schedule meetings');
  }
}

/** DELETE ...?id=<scheduled import id> stops waiting for that meeting. */
export async function DELETE(
  request: NextRequest,
  ctx: { params: Promise<{ connectionId: string }> },
) {
  const { connectionId } = await ctx.params;
  const { supabase, userId } = await signedIn();
  if (!userId) return unauthorized();
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id.' }, { status: 400 });
  const { error } = await supabase
    .from('scheduled_meeting_imports')
    .delete()
    .eq('id', id)
    .eq('connection_id', connectionId)
    .eq('status', 'waiting');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
