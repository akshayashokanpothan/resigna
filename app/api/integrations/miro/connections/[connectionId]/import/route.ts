import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  failure,
  ownConnection,
  signedIn,
  unauthorized,
} from '@/modules/integrations/meetings/http.server';
import { importBoard } from '@/modules/integrations/miro/miro.server';

const Body = z.object({
  projectId: z.string().uuid(),
  studyId: z.string().uuid().nullable(),
  boardId: z.string().min(1).max(200),
});

/**
 * POST /api/integrations/miro/connections/:id/import { projectId, studyId, boardId }
 * Imports a board's frames and stickies as suggested themes and observations
 * (RLS: the caller must be able to add them to the project). Safe to repeat.
 */
export async function POST(request: Request, ctx: { params: Promise<{ connectionId: string }> }) {
  const { connectionId } = await ctx.params;
  const { supabase, userId } = await signedIn();
  if (!userId) return unauthorized();
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Choose a board to import.' }, { status: 400 });
  }
  const connection = await ownConnection(supabase, connectionId);
  if (!connection || connection.provider !== 'miro') {
    return NextResponse.json({ error: 'Connection not found.' }, { status: 404 });
  }
  try {
    const result = await importBoard(supabase, { connection, ...parsed.data });
    return NextResponse.json({ result });
  } catch (e) {
    return failure(e, 'import the Miro board');
  }
}
