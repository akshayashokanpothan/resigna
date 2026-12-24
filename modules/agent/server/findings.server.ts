import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { hasChorus } from '@/modules/ai/providers';
import { loadAISettings, loadEligibleEvidence } from '@/modules/ai/repositories/ai.repository';
import { runClaimCheck, runFindingsIntro } from '@/modules/ai/server/findings.server';
import { AIRunError } from '@/modules/ai/server/pipeline';
import type { FindingsBlock, IntroAi, RenderedPage } from '@/modules/findings';
import {
  draftBlocks,
  orderInsights,
  pageNumbers,
  personalDataCheck,
  readableTexts,
  repairDisagreement,
  type DraftInsight,
} from '../domain/findings-draft.domain';
import { introProblem } from '../domain/findings-intro.domain';
import { findingsIntro, plural } from '../domain/run.domain';
import type { RunClaim, RunOptions, RunSummary, SelfCheck } from '../types/run.types';
import { must, rows, type Row } from './db.server';

interface RunRef {
  id: string;
  projectId: string;
  studyId: string;
  findingsPageId: string | null;
  options: RunOptions;
}

/** An accepted insight with its words and the quotes that may be shown under it. */
interface AcceptedInsight extends DraftInsight {
  statement: string;
  supportIds: string[];
  contradictIds: string[];
}

type PageNumbers = NonNullable<RunSummary['page']>;

/** Findings on one page; the rest stay on the Insights tab. */
const MAX_INSIGHTS = 30;

/**
 * The study's accepted insights with the numbers behind them. Counts only quotes the findings
 * page itself may show (accepted, consent granted, interview not sensitive), the same rule as
 * findings_insight_support() in migration 0060.
 */
async function acceptedInsights(
  supabase: SupabaseClient,
  run: Pick<RunRef, 'projectId' | 'studyId'>,
  onlyIds?: string[],
): Promise<AcceptedInsight[]> {
  const evidence =
    'stance, validation_status, evidence(id, validation_status, participants(label, consent_status), research_sources(id, study_id, is_sensitive, participants(label, consent_status)))';
  let query = supabase
    .from('insights')
    .select(
      `id, statement, confidence, evidence_links(${evidence}), insight_themes(themes(theme_observations(validation_status, observations(evidence_links(${evidence})))))`,
    )
    .eq('project_id', run.projectId)
    .eq('validation_status', 'accepted')
    .order('created_at')
    .limit(200);
  if (onlyIds) query = query.in('id', onlyIds);

  const list = (r: unknown): Row[] => (r as Row[] | null) ?? [];
  const found: AcceptedInsight[] = [];
  for (const i of await rows(query, 'load accepted insights')) {
    const direct = list(i['evidence_links']);
    const pushesBack = new Set(
      direct
        .filter((l) => l['validation_status'] === 'accepted' && l['stance'] === 'contradicts')
        .map((l) => (l['evidence'] as Row | null)?.['id']),
    );
    const links = [
      ...direct,
      ...list(i['insight_themes'])
        .flatMap((t) => list((t['themes'] as Row | null)?.['theme_observations']))
        .filter((m) => m['validation_status'] === 'accepted')
        .flatMap((m) => list((m['observations'] as Row | null)?.['evidence_links']))
        // It pushes back on this insight, so its place in the theme is no support for it.
        .filter((l) => !pushesBack.has((l['evidence'] as Row | null)?.['id'])),
    ].filter((l) => l['validation_status'] === 'accepted');

    const supports = new Map<string, { person: string | null; source: string }>();
    const against = new Set<string>();
    let inStudy = false;
    for (const l of links) {
      const e = l['evidence'] as Row | null;
      const source = e?.['research_sources'] as Row | null | undefined;
      if (!e || !source || e['validation_status'] === 'rejected') continue;
      if (l['stance'] === 'supports' && source['study_id'] === run.studyId) inStudy = true;
      const person = (e['participants'] ?? source['participants']) as Row | null;
      if (source['is_sensitive'] || (person && person['consent_status'] !== 'granted')) continue;
      const id = e['id'] as string;
      if (l['stance'] === 'supports') {
        supports.set(id, {
          person: (person?.['label'] as string | undefined) ?? null,
          source: source['id'] as string,
        });
      } else if (l['stance'] === 'contradicts') against.add(id);
    }
    if (!inStudy) continue;
    const shown = [...supports.values()];
    const contradictIds = [...against].filter((id) => !supports.has(id));
    found.push({
      id: i['id'] as string,
      statement: i['statement'] as string,
      supportIds: [...supports.keys()],
      contradictIds,
      confidence: (i['confidence'] as string | null) ?? null,
      people: [...new Set(shown.map((s) => s.person).filter((p): p is string => !!p))],
      interviews: [...new Set(shown.map((s) => s.source))],
      quotes: shown.length,
      contradicting: contradictIds.length,
    });
  }
  return found;
}

async function studyTitle(supabase: SupabaseClient, studyId: string): Promise<string> {
  const [study] = await rows(
    supabase.from('studies').select('title').eq('id', studyId),
    'load the study',
  );
  return (study?.['title'] as string | undefined) ?? 'this study';
}

/** Makes (or, on a retry, rewrites) the run's draft page. Null when there is nothing to write up. */
export async function draftFindings(
  supabase: SupabaseClient,
  run: RunRef,
  userId: string,
): Promise<{
  id: string;
  numbers: PageNumbers;
  /** Who wrote the introduction, when an engine did. */
  introBy: string | null;
  introNote: string | null;
} | null> {
  const insights = orderInsights(await acceptedInsights(supabase, run)).slice(0, MAX_INSIGHTS);
  if (insights.length === 0) return null;
  const study = await studyTitle(supabase, run.studyId);
  const numbers = pageNumbers(insights);
  const plain = findingsIntro({ ...numbers, study });
  const written =
    run.options.intro && !run.options.frugal
      ? await writeIntro(supabase, run, userId, { study, insights, plain })
      : null;
  const introAi = written && 'text' in written ? written : null;
  const fields = {
    title: `${study.slice(0, 180)}: what we found`,
    intro: introAi?.text ?? plain,
    intro_ai: introAi,
    draft_blocks: draftBlocks(insights, () => crypto.randomUUID()),
  };

  let id = run.findingsPageId;
  if (id) {
    await must(supabase.from('findings_pages').update(fields).eq('id', id), 'save the page');
  } else {
    const [page] = await rows(
      supabase
        .from('findings_pages')
        .insert({ ...fields, project_id: run.projectId, created_by: userId })
        .select('id'),
      'create the page',
    );
    id = page!['id'] as string;
    await must(
      supabase.from('agent_runs').update({ findings_page_id: id }).eq('id', run.id),
      'link the page',
    );
  }
  return {
    id,
    numbers: { title: fields.title, ...numbers },
    introBy: introAi?.by ?? null,
    introNote: introAi
      ? `${introAi.by} wrote the introduction.`
      : written && 'problem' in written
        ? `The introduction is the plain one, because ${written.problem}.`
        : null,
  };
}

/**
 * Asks the everyday engine for an introduction and checks it with rules. A page never waits for
 * it: when the engine can't answer, or says something the findings don't, the plain one is used.
 */
async function writeIntro(
  supabase: SupabaseClient,
  run: Pick<RunRef, 'projectId' | 'studyId'>,
  userId: string,
  basis: { study: string; insights: AcceptedInsight[]; plain: string },
): Promise<IntroAi | { problem: string } | null> {
  const { study, insights, plain } = basis;
  try {
    const written = await runFindingsIntro(supabase, {
      projectId: run.projectId,
      studyId: run.studyId,
      workspaceId: await workspaceOf(supabase, run.projectId),
      userId,
      study,
      insights: insights.map((i) => ({
        statement: i.statement,
        people: i.people.length,
        contradicting: i.contradicting,
      })),
    });
    if (!written) return null;
    const problem = introProblem(written.intro, {
      study,
      statements: insights.map((i) => i.statement),
    });
    if (problem) return { problem: `${written.engine}’s did not pass the checks: ${problem}` };
    return { by: written.engine, text: written.intro, plain };
  } catch (e) {
    if (!(e instanceof AIRunError)) throw e;
    return {
      problem:
        e.code === 'cap_reached'
          ? 'the workspace has reached its AI limit for the month'
          : 'the engine gave no usable answer',
    };
  }
}

/** Writes the introduction of a run's page again, for the person editing it. Saves nothing. */
export async function rewriteIntro(
  supabase: SupabaseClient,
  userId: string,
  run: Pick<RunRef, 'id' | 'projectId' | 'studyId'>,
  insightIds: string[],
): Promise<IntroAi | { problem: string }> {
  const accepted = await acceptedInsights(supabase, run, insightIds);
  if (accepted.length === 0) return { problem: 'the page holds no accepted insight' };
  const byId = new Map(accepted.map((i) => [i.id, i]));
  const insights = insightIds.flatMap((id) => byId.get(id) ?? []).slice(0, MAX_INSIGHTS);
  const study = await studyTitle(supabase, run.studyId);
  const plain = findingsIntro({ ...pageNumbers(insights), study });
  return (
    (await writeIntro(supabase, run, userId, { study, insights, plain })) ?? {
      problem: 'your plan has no engine that writes one',
    }
  );
}

async function workspaceOf(supabase: SupabaseClient, projectId: string): Promise<string> {
  const [project] = await rows(
    supabase.from('projects').select('workspace_id').eq('id', projectId),
    'load the project',
  );
  return project!['workspace_id'] as string;
}

/**
 * Asks Chorus whether a finding says more than its quotes. It changes nothing: what it finds is
 * kept with the run, and a person chooses the wording.
 */
export async function checkClaims(
  supabase: SupabaseClient,
  run: RunRef,
  userId: string,
): Promise<{ claims: RunClaim[]; check: SelfCheck }> {
  const skipped = (detail: string) => ({
    claims: [],
    check: { id: 'claims' as const, result: 'skipped' as const, detail },
  });
  const workspaceId = await workspaceOf(supabase, run.projectId);
  if (!hasChorus(await loadAISettings(supabase, workspaceId))) {
    return skipped('Not checked: Chorus is not available now');
  }
  const [page] = await rows(
    supabase.from('findings_pages').select('draft_blocks').eq('id', run.findingsPageId!),
    'load the page',
  );
  const refs = ((page?.['draft_blocks'] as FindingsBlock[] | undefined) ?? []).flatMap((b) =>
    b.kind === 'insight' && b.ref ? [b.ref] : [],
  );
  const [insights, eligible] = await Promise.all([
    refs.length ? acceptedInsights(supabase, run, refs) : [],
    loadEligibleEvidence(supabase, run.projectId),
  ]);
  const quotes = new Map(
    eligible.map((e) => [
      e.evidenceId,
      { id: e.evidenceId, participant: e.participantLabel, text: e.content },
    ]),
  );
  const read = (ids: string[], max: number) =>
    ids.flatMap((id) => quotes.get(id) ?? []).slice(0, max);
  const findings = insights
    .map((i) => ({
      id: i.id,
      statement: i.statement,
      supports: read(i.supportIds, 40),
      contradicts: read(i.contradictIds, 20),
    }))
    .filter((f) => f.supports.length > 0);
  if (findings.length === 0) return skipped('Not checked: no quote Chorus may read');

  let found;
  try {
    found = await runClaimCheck(supabase, {
      projectId: run.projectId,
      workspaceId,
      userId,
      input: {
        totalPeople: new Set(eligible.map((e) => e.participantId).filter(Boolean)).size,
        findings,
      },
    });
  } catch (e) {
    if (!(e instanceof AIRunError)) throw e;
    return skipped(
      e.code === 'cap_reached'
        ? 'Not checked: the workspace reached its AI limit for the month'
        : 'Not checked: Chorus gave no usable answer',
    );
  }
  const byId = new Map(findings.map((f) => [f.id, f]));
  const claims = found.map((c): RunClaim => ({
    insightId: c.id,
    statement: byId.get(c.id)!.statement,
    why: c.why,
    suggestion: c.suggestion,
    quoteIds: [...byId.get(c.id)!.supports, ...byId.get(c.id)!.contradicts].map((q) => q.id),
    status: 'open',
  }));
  return {
    claims,
    check: {
      id: 'claims',
      result: claims.length ? 'attention' : 'ok',
      detail: claims.length
        ? `${plural(claims.length, 'finding says', 'findings say')} more than ${claims.length === 1 ? 'its' : 'their'} quotes`
        : `${findings.length} of ${findings.length} findings`,
    },
  };
}

/**
 * Looks at the finished page the way a reader would, with rules, and fixes what it safely can:
 * counts and the note on disagreement. Anything about someone's words is only pointed out.
 */
export async function checkFindings(supabase: SupabaseClient, run: RunRef): Promise<SelfCheck[]> {
  const pageId = run.findingsPageId;
  if (!pageId) return [];
  const [page] = await rows(
    supabase
      .from('findings_pages')
      .select('intro, intro_ai, draft_blocks, status')
      .eq('id', pageId),
    'load the page',
  );
  const view = await readPage(supabase, pageId);
  if (!page || !view) {
    return [
      { id: 'evidence', result: 'attention', detail: 'The page was deleted before the check' },
    ];
  }

  const blocks = page['draft_blocks'] as FindingsBlock[];
  const findings = view.blocks.filter((b) => b.kind === 'insight');
  const refs = blocks.flatMap((b) => (b.kind === 'insight' && b.ref ? [b.ref] : []));
  const now = refs.length ? await acceptedInsights(supabase, run, refs) : [];

  // 1. Every finding still stands, on quotes a reader may see.
  const bare = findings.filter((b) => b.support.quotes === 0).length;
  const gone = refs.length - findings.length;
  const evidence: SelfCheck = {
    id: 'evidence',
    result: bare || gone ? 'attention' : 'ok',
    detail:
      bare || gone
        ? [
            bare
              ? `${plural(bare, 'finding has', 'findings have')} no quote that may be shown`
              : '',
            gone ? `${plural(gone, 'finding is', 'findings are')} no longer accepted` : '',
          ]
            .filter(Boolean)
            .join('; ')
        : `${findings.length} of ${findings.length} findings`,
  };

  // 2. The numbers in the intro match the data as it is now.
  const numbers = pageNumbers(now);
  const study = await studyTitle(supabase, run.studyId);
  const intro = findingsIntro({ ...numbers, study });
  // An engine's introduction holds no counts of its own; it stands while the data it was
  // written from does.
  const ai = page['intro_ai'] as IntroAi | null;
  const written = !!ai && page['intro'] === ai.text && ai.plain === intro;
  const introWrong = !written && page['intro'] !== intro;

  // 3. Disagreement is on the page, next to the finding it is about.
  const disagreement = repairDisagreement(
    blocks,
    new Map(findings.map((b) => [b.id, b.support.contradicting])),
    () => crypto.randomUUID(),
  );

  const canFix = page['status'] === 'draft' && (introWrong || disagreement.changed > 0);
  if (canFix) {
    await must(
      supabase
        .from('findings_pages')
        .update({
          ...(introWrong ? { intro, intro_ai: null } : {}),
          draft_blocks: disagreement.blocks,
        })
        .eq('id', pageId),
      'fix the page',
    );
  }
  const against = findings.filter((b) => b.support.contradicting > 0).length;

  // 4. No names or contact details, in anything a reader would see.
  const [after, flags] = await Promise.all([
    readPage(supabase, pageId),
    rows(
      supabase
        .from('pii_flags')
        .select('content')
        .eq('project_id', run.projectId)
        .neq('validation_status', 'rejected')
        .limit(1000),
      'load flagged personal details',
    ),
  ]);

  return [
    evidence,
    {
      id: 'counts',
      result: introWrong ? 'fixed' : 'ok',
      detail: `${introWrong ? 'Corrected: ' : ''}${plural(numbers.people, 'person', 'people')}, ${plural(numbers.interviews, 'interview')}`,
    },
    {
      id: 'disagreement',
      result: disagreement.changed ? 'fixed' : 'ok',
      detail: disagreement.changed
        ? `Corrected under ${plural(disagreement.changed, 'finding')}`
        : against
          ? `Noted under ${plural(against, 'finding')}`
          : 'No quotes push back',
    },
    personalDataCheck(
      readableTexts(after ?? view),
      flags.map((f) => f['content'] as string),
    ),
  ];
}

async function readPage(supabase: SupabaseClient, pageId: string): Promise<RenderedPage | null> {
  const { data, error } = await supabase.rpc('findings_page_view', {
    p_page_id: pageId,
    p_draft: true,
  });
  if (error) throw new Error(`read the page: ${error.message}`);
  return (data as RenderedPage | null) ?? null;
}
