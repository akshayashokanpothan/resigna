import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { ticketFailure, ticketRow } from '@/modules/actions/server/http.server';
import {
  sendTicket,
  ticketFor,
  TicketNotSavedError,
  ticketSources,
} from '@/modules/actions/server/tickets.server';

export const maxDuration = 30;

/**
 * Makes a Linear ticket from an accepted insight (POST {"teamId", "includeQuotes"?, "note"?}).
 * The ticket carries the insight, how many quotes back it, and a link to Resigna.
 * Quotes are included only when asked for, and only ones with full consent. The caller must be an editor (RLS).
 */
export async function POST(request: Request, ctx: { params: Promise<{ insightId: string }> }) {
  const { insightId } = await ctx.params;
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  const body = (await request.json().catch(() => null)) as {
    teamId?: unknown;
    includeQuotes?: unknown;
    note?: unknown;
  } | null;
  if (typeof body?.teamId !== 'string' || !body.teamId) {
    return NextResponse.json({ error: 'Choose the Linear team.' }, { status: 400 });
  }
  const note = typeof body.note === 'string' ? body.note.slice(0, 2000) : '';

  const { data: insight } = await supabase
    .from('insights')
    .select('id, validation_status')
    .eq('id', insightId)
    .maybeSingle();
  if (!insight) return NextResponse.json({ error: 'Insight not found.' }, { status: 404 });
  if (insight.validation_status !== 'accepted') {
    return NextResponse.json(
      { error: 'Accept the insight before making a ticket.' },
      { status: 409 },
    );
  }

  const [source] = await ticketSources(supabase, [insightId]);
  if (!source) return NextResponse.json({ error: 'Insight not found.' }, { status: 404 });
  try {
    const draft = ticketFor(source, { includeQuotes: body.includeQuotes === true, note });
    const row = await sendTicket(supabase, userId, source, body.teamId, draft);
    return NextResponse.json({ ticket: ticketRow(row) }, { status: 201 });
  } catch (e) {
    // The ticket exists in Linear; say so rather than losing track of it.
    if (e instanceof TicketNotSavedError) {
      return NextResponse.json({ error: e.message, url: e.url }, { status: 500 });
    }
    return ticketFailure(e, 'create the Linear ticket');
  }
}
