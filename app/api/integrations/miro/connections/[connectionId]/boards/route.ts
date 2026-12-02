import { NextResponse } from 'next/server';
import { accessToken } from '@/modules/integrations/meetings/meetings.server';
import {
  failure,
  ownConnection,
  signedIn,
  unauthorized,
} from '@/modules/integrations/meetings/http.server';
import { listBoards } from '@/modules/integrations/miro/miro.server';

/** GET /api/integrations/miro/connections/:id/boards — the boards this Miro sign-in can open. */
export async function GET(_request: Request, ctx: { params: Promise<{ connectionId: string }> }) {
  const { connectionId } = await ctx.params;
  const { supabase, userId } = await signedIn();
  if (!userId) return unauthorized();
  const connection = await ownConnection(supabase, connectionId);
  if (!connection || connection.provider !== 'miro') {
    return NextResponse.json({ error: 'Connection not found.' }, { status: 404 });
  }
  try {
    const token = await accessToken(supabase, connection);
    return NextResponse.json({ boards: await listBoards(token) });
  } catch (e) {
    return failure(e, 'list Miro boards');
  }
}
