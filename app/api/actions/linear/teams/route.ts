import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { listTeams } from '@/modules/actions/server/linear.server';
import { ticketFailure } from '@/modules/actions/server/http.server';

/** The Linear teams the signed-in person can create tickets in. */
export async function GET() {
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub)
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  try {
    return NextResponse.json({ teams: await listTeams(supabase) });
  } catch (e) {
    return ticketFailure(e, 'load your Linear teams');
  }
}
