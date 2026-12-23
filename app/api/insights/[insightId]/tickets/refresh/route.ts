import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { issueStates } from '@/modules/actions/server/linear.server';
import { TICKET_COLUMNS, ticketRow } from '@/modules/actions/server/http.server';

export const maxDuration = 30;

/** Asks Linear for the current status of an insight's tickets and saves it. */
export async function POST(_request: Request, ctx: { params: Promise<{ insightId: string }> }) {
  const { insightId } = await ctx.params;
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub)
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  const { data: rows } = await supabase
    .from('insight_tickets')
    .select(TICKET_COLUMNS)
    .eq('insight_id', insightId)
    .eq('tool', 'linear');
  const tickets = rows ?? [];
  if (tickets.length === 0) return NextResponse.json({ tickets: [] });

  let states;
  try {
    states = await issueStates(
      supabase,
      tickets.map((t) => t.external_id as string),
    );
  } catch (e) {
    // Showing the last known status beats an error on every insight.
    console.error('[tickets] refresh', e);
    return NextResponse.json({ tickets: tickets.map(ticketRow), stale: true });
  }
  const now = new Date().toISOString();
  const updated = [];
  for (const t of tickets) {
    const s = states.find((x) => x.externalId === t.external_id);
    if (!s) {
      updated.push(ticketRow(t));
      continue;
    }
    const { data } = await supabase
      .from('insight_tickets')
      .update({ state_name: s.stateName, stage: s.stage, last_synced_at: now })
      .eq('id', t.id)
      .select(TICKET_COLUMNS)
      .single();
    updated.push(ticketRow(data ?? t));
  }
  return NextResponse.json({ tickets: updated });
}
