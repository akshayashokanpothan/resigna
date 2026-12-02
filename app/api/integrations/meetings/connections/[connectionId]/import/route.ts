import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  failure,
  ownConnection,
  signedIn,
  unauthorized,
} from '@/modules/integrations/meetings/http.server';
import { importMeetings } from '@/modules/integrations/meetings/import.server';
import { isMeetingProvider } from '@/modules/integrations/meetings/providers';

export const maxDuration = 300;

const Body = z.object({
  projectId: z.string().uuid(),
  studyId: z.string().uuid(),
  externalIds: z.array(z.string().min(1).max(500)).min(1).max(20),
});

/**
 * POST /api/integrations/meetings/connections/:id/import { projectId, studyId, externalIds }
 * Imports the chosen meetings' transcripts as sources (RLS: the caller must be
 * able to add sources to the project). Importing again updates the source.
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
  if (!connection || !isMeetingProvider(connection.provider)) {
    return NextResponse.json({ error: 'Connection not found.' }, { status: 404 });
  }
  const meeting = { ...connection, provider: connection.provider };
  try {
    const results = await importMeetings(supabase, { connection: meeting, userId, ...parsed.data });
    return NextResponse.json({ results });
  } catch (e) {
    return failure(e, 'import meetings');
  }
}
