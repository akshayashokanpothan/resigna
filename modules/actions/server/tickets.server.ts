import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/config/env';
import { ROUTES } from '@/shared/constants/routes';
import { buildTicket, type TicketDraft, type TicketInsight } from '../domain/ticket';
import { TICKET_COLUMNS } from './http.server';
import { createIssue } from './linear.server';

type Row = Record<string, unknown>;

export interface TicketSource extends TicketInsight {
  id: string;
  projectId: string;
}

/**
 * Accepted insights as ticket material. Every accepted quote is counted, but only quotes whose
 * participant gave full consent, from interviews not marked sensitive, may be copied out of
 * Resigna.
 */
export async function ticketSources(
  supabase: SupabaseClient,
  insightIds: string[],
): Promise<TicketSource[]> {
  if (insightIds.length === 0) return [];
  const { data, error } = await supabase
    .from('insights')
    .select(
      'id, project_id, statement, confidence, confidence_basis, evidence_links(stance, validation_status, evidence(content, validation_status, participants(consent_status), research_sources(title, is_sensitive, participants(consent_status))))',
    )
    .in('id', insightIds)
    .eq('validation_status', 'accepted');
  if (error) throw new Error(`load insights for tickets: ${error.message}`);
  const found = ((data ?? []) as unknown as Row[]).map((i): TicketSource => {
    const links = ((i['evidence_links'] as Row[] | null) ?? []).filter(
      (l) => l['validation_status'] === 'accepted' && l['evidence'],
    );
    const supporting = links.filter((l) => l['stance'] === 'supports');
    return {
      id: i['id'] as string,
      projectId: i['project_id'] as string,
      statement: i['statement'] as string,
      confidence: (i['confidence'] as string | null) ?? null,
      confidenceBasis: (i['confidence_basis'] as string | null) ?? null,
      supports: supporting.flatMap((l) => {
        const e = l['evidence'] as Row;
        const source = e['research_sources'] as Row | null;
        const person = (e['participants'] ?? source?.['participants']) as Row | null | undefined;
        if (!source || source['is_sensitive'] || e['validation_status'] === 'rejected') return [];
        if (person && person['consent_status'] !== 'granted') return [];
        return [{ content: e['content'] as string, sourceTitle: source['title'] as string }];
      }),
      supportCount: supporting.length,
      contradictCount: links.filter((l) => l['stance'] === 'contradicts').length,
    };
  });
  const byId = new Map(found.map((f) => [f.id, f]));
  return insightIds.flatMap((id) => byId.get(id) ?? []);
}

/** The text of a ticket, the same for the preview and for what is sent. */
export const ticketFor = (
  insight: TicketSource,
  options: { includeQuotes: boolean; note?: string },
): TicketDraft =>
  buildTicket(insight, {
    ...options,
    insightUrl: `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')}${ROUTES.project(insight.projectId, 'insights')}`,
  });

/** The ticket is in Linear, but its link could not be saved here. */
export class TicketNotSavedError extends Error {
  constructor(
    readonly identifier: string,
    readonly url: string,
  ) {
    super(`The ticket ${identifier} was created in Linear, but Resigna could not save the link.`);
  }
}

/** Creates one Linear issue as the signed-in person and remembers it. Returns the saved row. */
export async function sendTicket(
  supabase: SupabaseClient,
  userId: string,
  insight: Pick<TicketSource, 'id' | 'projectId'>,
  teamId: string,
  draft: TicketDraft,
): Promise<Row> {
  const issue = await createIssue(supabase, {
    teamId,
    title: draft.title,
    description: draft.body,
  });
  const { data, error } = await supabase
    .from('insight_tickets')
    .insert({
      project_id: insight.projectId,
      insight_id: insight.id,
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
  if (error || !data) throw new TicketNotSavedError(issue.identifier, issue.url);
  return data as Row;
}
