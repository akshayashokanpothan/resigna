import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { env } from '@/config/env';
import { ROUTES } from '@/shared/constants/routes';
import { buildTicket } from '@/modules/actions/domain/ticket';
import { createIssue } from '@/modules/actions/server/linear.server';
import { TICKET_COLUMNS, ticketFailure, ticketRow } from '@/modules/actions/server/http.server';

export const maxDuration = 30;

/**
 * Makes a Linear ticket from an accepted insight (POST {"teamId", "includeQuotes"?, "note"?}).
 * The ticket carries the insight, how many quotes back it, and a link to Resigna.
 * Quotes are included only when asked for. The caller must be an editor (RLS).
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
    .select('id, project_id, statement, confidence, confidence_basis, validation_status')
    .eq('id', insightId)
    .maybeSingle();
  if (!insight) return NextResponse.json({ error: 'Insight not found.' }, { status: 404 });
  if (insight.validation_status !== 'accepted') {
    return NextResponse.json(
      { error: 'Accept the insight before making a ticket.' },
      { status: 409 },
    );
  }

  const { data: links } = await supabase
    .from('evidence_links')
    .select('evidence_id, stance')
    .eq('insight_id', insightId)
    .eq('validation_status', 'accepted');
  const supportIds = (links ?? [])
    .filter((l) => l.stance === 'supports')
    .map((l) => l.evidence_id as string);
  const contradictCount = (links ?? []).filter((l) => l.stance === 'contradicts').length;

  let supports: { content: string; sourceTitle: string }[] = [];
  if (body.includeQuotes === true && supportIds.length > 0) {
    const { data: ev } = await supabase
      .from('evidence')
      .select('id, content, source_id')
      .in('id', supportIds.slice(0, 3));
    const sourceIds = [...new Set((ev ?? []).map((e) => e.source_id as string))];
    const { data: src } = await supabase
      .from('research_sources')
      .select('id, title')
      .in('id', sourceIds);
    const titles = new Map((src ?? []).map((s) => [s.id as string, s.title as string]));
    supports = (ev ?? []).map((e) => ({
      content: e.content as string,
      sourceTitle: titles.get(e.source_id as string) ?? 'Source',
    }));
  }
  // The count shown in the ticket is the real one, even when only some quotes are included.
  const padded = [...supports];
  while (padded.length < supportIds.length) padded.push({ content: '', sourceTitle: '' });

  const draft = buildTicket(
    {
      statement: insight.statement as string,
      confidence: (insight.confidence as string | null) ?? null,
      confidenceBasis: (insight.confidence_basis as string | null) ?? null,
      supports: padded,
      contradictCount,
    },
    {
      insightUrl: `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')}${ROUTES.project(insight.project_id as string, 'insights')}`,
      includeQuotes: body.includeQuotes === true,
      note,
    },
  );

  let issue;
  try {
    issue = await createIssue(supabase, {
      teamId: body.teamId,
      title: draft.title,
      description: draft.body,
    });
  } catch (e) {
    return ticketFailure(e, 'create the Linear ticket');
  }

  const { data, error } = await supabase
    .from('insight_tickets')
    .insert({
      project_id: insight.project_id,
      insight_id: insightId,
      tool: 'linear',
      external_id: issue.externalId,
      identifier: issue.identifier,
      url: issue.url,
      title: issue.title,
      state_name: issue.stateName,
      stage: issue.stage,
      connection_id: issue.connectionId,
      created_by: userId,
      last_synced_at: new Date().toISOString(),
    })
    .select(TICKET_COLUMNS)
    .single();
  if (error || !data) {
    // The ticket exists in Linear; say so rather than losing track of it.
    return NextResponse.json(
      {
        error: `The ticket ${issue.identifier} was created in Linear, but Resigna could not save the link.`,
        url: issue.url,
      },
      { status: 500 },
    );
  }
  return NextResponse.json({ ticket: ticketRow(data) }, { status: 201 });
}
