import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadEligibleEvidence } from '@/modules/ai/repositories/ai.repository';
import type { EligibleEvidence } from '@/modules/ai/types';
import { LinearAccessError } from '@/modules/actions/server/linear.server';
import {
  sendTicket,
  ticketFor,
  TicketNotSavedError,
  ticketSources,
} from '@/modules/actions/server/tickets.server';
import type { FindingsBlock } from '@/modules/findings';
import { ReconnectError } from '@/modules/integrations/meetings/meetings.server';
import { logger } from '@/shared/logger';
import { insightDoubt, plural, voicesLine } from '../domain/run.domain';
import type {
  EvidenceReviewData,
  InsightReviewData,
  ReviewData,
  ReviewDecision,
  ReviewGroup,
  ReviewKind,
  ReviewObservation,
  ReviewQuote,
  RunSummary,
  TicketReviewData,
} from '../types/run.types';
import { logEvent, must, rows, RunError, type Row } from './db.server';

interface RunRef {
  id: string;
  projectId: string;
  studyId: string;
}

/** Ids per request, so a long list never makes a request address too long. */
const CHUNK = 100;
const chunks = <T>(list: T[]): T[][] =>
  Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) =>
    list.slice(i * CHUNK, (i + 1) * CHUNK),
  );

/**
 * What waits for a person at a stop. Read fresh each time and through the consent filter, so a
 * quote whose participant withdrew in the meantime is no longer here to accept.
 */
export async function loadReview(
  supabase: SupabaseClient,
  run: RunRef,
  kind: ReviewKind,
): Promise<ReviewData> {
  if (kind === 'review_evidence') return loadEvidenceReview(supabase, run);
  if (kind === 'review_insights') return loadInsightReview(supabase, run);
  return loadTicketReview(supabase, run);
}

async function allowedQuotes(supabase: SupabaseClient, projectId: string) {
  const [eligible, sources] = await Promise.all([
    loadEligibleEvidence(supabase, projectId),
    rows(
      supabase
        .from('research_sources')
        .select('id, title, source_type')
        .eq('project_id', projectId),
      'load interviews',
    ),
  ]);
  const titles = new Map(sources.map((s) => [s['id'] as string, s['title'] as string]));
  const surveys = new Set(
    sources.filter((s) => s['source_type'] === 'survey_response').map((s) => s['id'] as string),
  );
  const byId = new Map(eligible.map((e) => [e.evidenceId, e]));
  const toQuote = (e: EligibleEvidence): ReviewQuote => ({
    id: e.evidenceId,
    text: e.content,
    participant: e.participantLabel,
    source: titles.get(e.sourceId) ?? 'Interview',
    sourceId: e.sourceId,
    ...(surveys.has(e.sourceId) ? { survey: true } : {}),
  });
  const quotesOf = (links: Row[], stance: string): ReviewQuote[] => {
    const seen = new Set<string>();
    return links.flatMap((l) => {
      const e = byId.get(l['evidence_id'] as string);
      if (!e || l['stance'] !== stance || l['validation_status'] === 'rejected') return [];
      if (seen.has(e.evidenceId)) return [];
      seen.add(e.evidenceId);
      return [toQuote(e)];
    });
  };
  return { eligible, quotesOf };
}

const observationFields = (places: string) =>
  `id, content, ai_rationale, evidence_links(evidence_id, stance, validation_status), theme_observations${places}(validation_status, themes(id, name, validation_status, ai_rationale))`;

async function loadEvidenceReview(
  supabase: SupabaseClient,
  run: RunRef,
): Promise<EvidenceReviewData> {
  const [{ quotesOf }, waiting, unplaced] = await Promise.all([
    allowedQuotes(supabase, run.projectId),
    rows(
      supabase
        .from('observations')
        .select(observationFields(''))
        .eq('project_id', run.projectId)
        .eq('study_id', run.studyId)
        .eq('origin', 'ai')
        .eq('validation_status', 'suggested')
        .order('created_at')
        .limit(500),
      'load observations to review',
    ),
    // Accepted earlier, but a theme is suggested for them now. Themes group the whole project.
    rows(
      supabase
        .from('observations')
        .select(observationFields('!inner'))
        .eq('project_id', run.projectId)
        .eq('validation_status', 'accepted')
        .eq('theme_observations.validation_status', 'suggested')
        .order('created_at')
        .limit(500),
      'load observations to place in themes',
    ),
  ]);
  const placing = new Set(unplaced.map((o) => o['id'] as string));

  const groups = new Map<string, ReviewGroup>();
  const loose: ReviewObservation[] = [];
  for (const o of [...waiting, ...unplaced]) {
    const quotes = quotesOf((o['evidence_links'] as Row[] | null) ?? [], 'supports');
    if (quotes.length === 0) continue;
    const item: ReviewObservation = {
      id: o['id'] as string,
      text: o['content'] as string,
      why: (o['ai_rationale'] as string | null) ?? null,
      quotes,
      accepted: placing.has(o['id'] as string),
    };
    const theme = ((o['theme_observations'] as Row[] | null) ?? [])
      .filter((m) => m['validation_status'] === 'suggested')
      .map((m) => m['themes'] as Row | null)
      .find((t) => t && t['validation_status'] !== 'rejected');
    if (!theme) {
      if (!item.accepted) loose.push(item);
      continue;
    }
    const id = theme['id'] as string;
    const isNew = theme['validation_status'] === 'suggested';
    const group: ReviewGroup = groups.get(id) ?? {
      themeId: id,
      name: theme['name'] as string,
      kind: isNew ? 'new' : 'existing',
      why: isNew ? ((theme['ai_rationale'] as string | null) ?? null) : null,
      observations: [],
    };
    group.observations.push(item);
    groups.set(id, group);
  }
  const list = [...groups.values()].sort((a, b) => b.observations.length - a.observations.length);
  if (loose.length) {
    list.push({
      themeId: null,
      name: 'Not in a theme',
      kind: 'none',
      why: null,
      observations: loose,
    });
  }
  return { kind: 'review_evidence', groups: list };
}

async function loadInsightReview(
  supabase: SupabaseClient,
  run: RunRef,
): Promise<InsightReviewData> {
  const [{ eligible, quotesOf }, insights] = await Promise.all([
    allowedQuotes(supabase, run.projectId),
    rows(
      supabase
        .from('insights')
        .select(
          'id, statement, confidence, confidence_basis, ai_runs(agent_run_id), evidence_links(evidence_id, stance, validation_status)',
        )
        .eq('project_id', run.projectId)
        .eq('origin', 'ai')
        .eq('validation_status', 'suggested')
        .order('created_at')
        .limit(100),
      'load insights to review',
    ),
  ]);
  const people = new Set(eligible.map((e) => e.participantId).filter(Boolean)).size;
  const list = insights.map((i) => {
    const links = (i['evidence_links'] as Row[] | null) ?? [];
    const supports = quotesOf(links, 'supports');
    const contradicts = quotesOf(links, 'contradicts');
    return {
      id: i['id'] as string,
      statement: i['statement'] as string,
      confidence: (i['confidence'] as string | null) ?? null,
      basis: (i['confidence_basis'] as string | null) ?? null,
      supports,
      contradicts,
      voices: voicesLine(supports),
      doubt: insightDoubt({ supports, contradicts }, people),
      earlier: (i['ai_runs'] as Row | null)?.['agent_run_id'] !== run.id,
    };
  });
  return {
    kind: 'review_insights',
    people,
    // An insight with nothing left under it can't be accepted, so it isn't offered.
    insights: list
      .filter((i) => i.supports.length > 0)
      .sort(
        (a, b) => Number(!!a.doubt) - Number(!!b.doubt) || b.supports.length - a.supports.length,
      ),
  };
}

/** Insights on the run's page that have no ticket yet, with the exact text Linear would get. */
async function loadTicketReview(supabase: SupabaseClient, run: RunRef): Promise<TicketReviewData> {
  const [page] = await rows(
    supabase
      .from('agent_runs')
      .select('findings_pages(draft_blocks)')
      .eq('id', run.id)
      .eq('project_id', run.projectId),
    'load the page',
  );
  const blocks = ((page?.['findings_pages'] as Row | null)?.['draft_blocks'] ??
    []) as FindingsBlock[];
  const ids = [
    ...new Set(blocks.flatMap((b) => (b.kind === 'insight' && b.ref ? [b.ref] : []))),
  ].slice(0, CHUNK);
  if (ids.length === 0) return { kind: 'review_tickets', tickets: [] };
  const [sources, made] = await Promise.all([
    ticketSources(supabase, ids),
    rows(
      supabase.from('insight_tickets').select('insight_id').in('insight_id', ids),
      'look for tickets',
    ),
  ]);
  const has = new Set(made.map((t) => t['insight_id'] as string));
  return {
    kind: 'review_tickets',
    tickets: sources
      .filter((s) => !has.has(s.id))
      .map((s) => ({
        insightId: s.id,
        statement: s.statement,
        confidence: s.confidence,
        quotes: s.supportCount ?? s.supports.length,
        contradicting: s.contradictCount,
        plain: ticketFor(s, { includeQuotes: false }),
        withQuotes: s.supports.length ? ticketFor(s, { includeQuotes: true }) : null,
      })),
  };
}

/**
 * A person's decision at a stop. Runs with their own signed-in client, never with R-Agent's token.
 * Ticked items are accepted; the rest stay as suggestions in their usual places.
 */
export async function submitReview(
  supabase: SupabaseClient,
  userId: string,
  run: RunRef & { status: string; summary: RunSummary },
  decision: ReviewDecision,
): Promise<void> {
  if (run.status !== 'waiting') throw new RunError('This run is not waiting for a review.', 409);

  // Take the step first, so a double click or two reviewers can't both apply a decision.
  const taken = await rows(
    supabase
      .from('agent_run_steps')
      .update({ status: 'running' })
      .eq('run_id', run.id)
      .eq('kind', decision.kind)
      .eq('status', 'waiting')
      .select('position'),
    'open the review',
  );
  if (taken.length === 0) throw new RunError('This review was already answered.', 409);

  let outcome: { detail: string; log: string; summary: RunSummary };
  try {
    if (decision.kind === 'review_evidence') {
      outcome = await keepEvidence(supabase, userId, run, decision);
    } else if (decision.kind === 'review_insights') {
      outcome = await keepInsights(supabase, userId, run, decision);
    } else {
      outcome = await createTickets(supabase, userId, run, decision);
    }
  } catch (e) {
    await supabase
      .from('agent_run_steps')
      .update({ status: 'waiting' })
      .eq('run_id', run.id)
      .eq('kind', decision.kind);
    throw e;
  }

  await must(
    supabase
      .from('agent_run_steps')
      .update({ status: 'done', detail: outcome.detail, finished_at: new Date().toISOString() })
      .eq('run_id', run.id)
      .eq('kind', decision.kind),
    'close the review',
  );
  await logEvent(
    supabase,
    run,
    {
      review_evidence: 'Reviewed evidence and themes',
      review_insights: 'Reviewed insights',
      review_tickets: outcome.summary.ticketIds?.length
        ? 'Created Linear tickets'
        : 'Skipped Linear tickets',
    }[decision.kind],
    outcome.log,
    userId,
  );
  await must(
    supabase
      .from('agent_runs')
      .update({ status: 'working', summary: { ...run.summary, ...outcome.summary } })
      .eq('id', run.id)
      .eq('status', 'waiting'),
    'continue the run',
  );
}

const reviewed = (userId: string) => ({
  validation_status: 'accepted',
  reviewed_by: userId,
  reviewed_at: new Date().toISOString(),
});

async function keepEvidence(
  supabase: SupabaseClient,
  userId: string,
  run: RunRef,
  decision: Extract<ReviewDecision, { kind: 'review_evidence' }>,
) {
  const { groups } = await loadEvidenceReview(supabase, run);
  const ticked = new Set(decision.observationIds);
  const tickedThemes = new Set(decision.themeIds);
  const all = groups.flatMap((g) => g.observations);
  const kept = all.filter((o) => ticked.has(o.id));
  const fields = reviewed(userId);

  // Quotes first, then what rests on them, so nothing is ever accepted above an unaccepted quote.
  const quoteIds = [...new Set(kept.flatMap((o) => o.quotes.map((q) => q.id)))];
  for (const ids of chunks(quoteIds)) {
    await must(
      supabase
        .from('evidence')
        .update(fields)
        .in('id', ids)
        .eq('project_id', run.projectId)
        .eq('validation_status', 'suggested'),
      'accept quotes',
    );
  }
  for (const o of kept) {
    await must(
      supabase
        .from('evidence_links')
        .update(fields)
        .eq('observation_id', o.id)
        .in(
          'evidence_id',
          o.quotes.map((q) => q.id),
        )
        .eq('validation_status', 'suggested'),
      'accept links',
    );
  }
  for (const ids of chunks(kept.map((o) => o.id))) {
    await must(
      supabase
        .from('observations')
        .update(fields)
        .in('id', ids)
        .eq('project_id', run.projectId)
        .eq('validation_status', 'suggested'),
      'accept observations',
    );
  }

  let themes = 0;
  for (const g of groups) {
    if (!g.themeId) continue;
    const inside = g.observations.filter((o) => ticked.has(o.id)).map((o) => o.id);
    if (inside.length === 0 || (g.kind === 'new' && !tickedThemes.has(g.themeId))) continue;
    if (g.kind === 'new') {
      await must(
        supabase
          .from('themes')
          .update(fields)
          .eq('id', g.themeId)
          .eq('project_id', run.projectId)
          .eq('validation_status', 'suggested'),
        'accept a theme',
      );
      themes++;
    }
    for (const ids of chunks(inside)) {
      await must(
        supabase
          .from('theme_observations')
          .update(fields)
          .eq('theme_id', g.themeId)
          .in('observation_id', ids)
          .eq('validation_status', 'suggested'),
        'accept places in a theme',
      );
    }
    // An observation that was not kept can't hold a place in an accepted theme.
    const outside = g.observations.filter((o) => !ticked.has(o.id)).map((o) => o.id);
    for (const ids of chunks(outside)) {
      await must(
        supabase
          .from('theme_observations')
          .delete()
          .eq('theme_id', g.themeId)
          .in('observation_id', ids)
          .eq('validation_status', 'suggested'),
        'clear places in a theme',
      );
    }
  }

  // Ones accepted earlier were only placed in a theme here, so they don't count as kept again.
  const placed = kept.filter((o) => o.accepted).length;
  const fresh = kept.length - placed;
  const left = all.filter((o) => !o.accepted).length - fresh;
  const newQuotes = new Set(
    kept.filter((o) => !o.accepted).flatMap((o) => o.quotes.map((q) => q.id)),
  ).size;
  return {
    detail: [
      fresh || !placed ? `${fresh} kept` : null,
      placed ? `${placed} placed in themes` : null,
      left ? `${left} left` : null,
    ]
      .filter(Boolean)
      .join(', '),
    log: `Kept ${plural(fresh, 'observation')}, ${plural(newQuotes, 'quote')} and ${plural(themes, 'new theme')}.${placed ? ` Placed ${plural(placed, 'observation')} you had already accepted.` : ''}${left ? ` ${left} stay as suggestions.` : ''}`,
    summary: { keptObservations: fresh, leftObservations: left },
  };
}

async function keepInsights(
  supabase: SupabaseClient,
  userId: string,
  run: RunRef,
  decision: Extract<ReviewDecision, { kind: 'review_insights' }>,
) {
  const { insights } = await loadInsightReview(supabase, run);
  const ticked = new Set(decision.insightIds);
  const kept = insights.filter((i) => ticked.has(i.id));
  const fields = reviewed(userId);
  for (const i of kept) {
    const quoteIds = [...i.supports, ...i.contradicts].map((q) => q.id);
    for (const ids of chunks(quoteIds)) {
      await must(
        supabase
          .from('evidence_links')
          .update(fields)
          .eq('insight_id', i.id)
          .in('evidence_id', ids)
          .eq('validation_status', 'suggested'),
        'accept an insight’s quotes',
      );
    }
    await must(
      supabase
        .from('insights')
        .update(fields)
        .eq('id', i.id)
        .eq('project_id', run.projectId)
        .eq('validation_status', 'suggested'),
      'accept an insight',
    );
  }
  const left = insights.length - kept.length;
  return {
    detail: `${kept.length} kept${left ? `, ${left} left` : ''}`,
    log: `Kept ${plural(kept.length, 'insight')}.${left ? ` ${left} ${left === 1 ? 'stays as a suggestion' : 'stay as suggestions'}.` : ''}`,
    summary: { keptInsights: kept.length, leftInsights: left },
  };
}

/**
 * Sends the tickets a person approved, through their own Linear sign-in, one after another. The
 * text they saw must still be the text that would go out. If Linear stops half way, the tickets
 * already made are kept and the stop stays open for the rest.
 */
async function createTickets(
  supabase: SupabaseClient,
  userId: string,
  run: RunRef & { summary: RunSummary },
  decision: Extract<ReviewDecision, { kind: 'review_tickets' }>,
) {
  const { tickets } = await loadTicketReview(supabase, run);
  const open = new Map(tickets.map((t) => [t.insightId, t]));
  for (const wanted of decision.tickets) {
    const t = open.get(wanted.insightId);
    const now = t && decision.includeQuotes ? (t.withQuotes ?? t.plain) : t?.plain;
    if (!now || now.title !== wanted.title || now.body !== wanted.body) {
      throw new RunError(
        'Something changed since you opened this. Nothing was sent: read the tickets again.',
        409,
      );
    }
  }

  const made = [...(run.summary.ticketIds ?? [])];
  let sent = 0;
  for (const t of decision.tickets) {
    try {
      const row = await sendTicket(
        supabase,
        userId,
        { id: t.insightId, projectId: run.projectId },
        decision.teamId,
        { title: t.title, body: t.body },
      );
      made.push(row['id'] as string);
      sent++;
    } catch (e) {
      if (sent) {
        await must(
          supabase
            .from('agent_runs')
            .update({ summary: { ...run.summary, ticketIds: made } })
            .eq('id', run.id),
          'save the tickets made so far',
        );
      }
      throw new RunError(
        `${sent ? `${sent} of ${plural(decision.tickets.length, 'ticket')} created. ` : 'No ticket was created. '}${linearProblem(e, run.id)}`,
        502,
      );
    }
  }
  const left = tickets.length - sent;
  return {
    detail: made.length ? `${plural(made.length, 'ticket')} created` : 'No tickets',
    log: made.length
      ? `${plural(made.length, 'ticket')} created${decision.includeQuotes ? ', with quotes' : ', without quotes'}.`
      : 'Nothing was sent to Linear.',
    summary: { ticketIds: made, leftTickets: left },
  };
}

function linearProblem(e: unknown, runId: string): string {
  if (e instanceof LinearAccessError || e instanceof TicketNotSavedError) return e.message;
  if (e instanceof ReconnectError) {
    return 'Sign in to Linear again in Settings, Integrations, then try the rest.';
  }
  logger.error('R-Agent: a Linear ticket failed', { runId, error: e });
  return 'Linear did not answer as expected. Try the rest again.';
}
