import { NextResponse, type NextRequest } from 'next/server';
import {
  failure,
  ownConnection,
  signedIn,
  unauthorized,
} from '@/modules/integrations/meetings/http.server';
import { PROVIDERS } from '@/modules/integrations/meetings/providers';
import { accessToken, listMeetings } from '@/modules/integrations/meetings/meetings.server';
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
    const token = await accessToken(supabase, connection);
    const meetings = await listMeetings(meeting.provider, token);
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
