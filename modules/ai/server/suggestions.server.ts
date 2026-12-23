import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createOffsetMap } from '@/shared/utils/text-offsets';
import { getAIProvider } from '../providers';
import {
  loadAISettings,
  loadEligibleEvidence,
  loadBriefForAi,
  loadEligibleNotes,
  loadEligibleSegments,
} from '../repositories/ai.repository';
import { analyzeSourceV1, segmentIdOf, type AnalyzeSourceInput } from '../tasks/analyze-source.v1';
import { extractObservationsV2, observationEvidenceIds } from '../tasks/extract-observations.v2';
import { evidenceIdOfTag, suggestTagsV1, TAG_CATEGORIES } from '../tasks/suggest-tags.v1';
import { locateQuote } from '../text/locate';
import { findPatternPii, maskRanges } from '../text/pii-patterns';
import type { EligibleSegment } from '../types';
import { formatClock } from '@/modules/research/domain/notes.domain';
import { AIRunError } from './pipeline';
import { runAITask } from './run-task.server';
import { validateBriefTag } from '@/modules/brief/domain/brief-context';

/**
 * The three AI suggestion runs on a source (roadmap Phase 4a). Each run goes
 * through the guarded pipeline (AI on, under the cap, consent filter, schema
 * and citation checks, ai_runs record), then saves what it found as
 * suggestions: origin 'ai', validation_status 'suggested', with the reason
 * and the run id. Nothing becomes research until a person accepts it.
 */

export type SuggestionKind = 'evidence' | 'observations' | 'tags';

export interface SuggestionResult {
  kind: SuggestionKind;
  runIds: string[];
  created: { evidence: number; personalData: number; observations: number; tags: number };
  /** Suggestions the model made that couldn't be matched to the source, so were dropped. */
  dropped: number;
  /** Parts of the source AI was not allowed to read (consent or sensitivity), with the source's total. */
  held?: { parts: number; total: number };
  costUsd: number;
}

/** One step of a run, reported as it happens so people can follow what the AI does. */
export interface RunStepEvent {
  id: string;
  label: string;
  state: 'running' | 'done';
  detail?: string;
}
export type OnStep = (step: RunStepEvent) => void;

type Row = Record<string, unknown>;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Reports a step as running, runs it, then reports it done with what it found. */
export function stepper(onStep: OnStep | undefined) {
  return async function step<T>(
    id: string,
    label: string,
    work: () => Promise<T>,
    detail: (value: T) => string,
  ): Promise<T> {
    onStep?.({ id, label, state: 'running' });
    const value = await work();
    onStep?.({ id, label, state: 'done', detail: detail(value) });
    return value;
  };
}

/** About 15k tokens of source per run; longer sources take several runs. */
const MAX_CHARS_PER_RUN = 60_000;

interface SourceContext {
  id: string;
  projectId: string;
  studyId: string;
  sourceType: string;
  participantId: string | null;
  text: string;
  studyGoal: string | null;
  researchQuestions: string[];
  workspaceId: string;
}

async function loadSource(supabase: SupabaseClient, sourceId: string): Promise<SourceContext> {
  const { data, error } = await supabase
    .from('research_sources')
    .select(
      'id, project_id, study_id, source_type, participant_id, content_text, status, studies(goal, research_questions), projects(workspace_id, status)',
    )
    .eq('id', sourceId)
    .maybeSingle();
  if (error) throw new Error(`could not load the source: ${error.message}`);
  if (!data) throw new AIRunError('invalid_input', 'Source not found.');
  const row = data as Row;
  const study = row['studies'] as Row | null;
  const project = row['projects'] as Row | null;
  if (project?.['status'] === 'archived') {
    throw new AIRunError('invalid_input', 'This project is archived.');
  }
  if (row['status'] !== 'ready' || !row['content_text']) {
    throw new AIRunError('invalid_input', 'The source text is not ready yet.');
  }
  return {
    id: row['id'] as string,
    projectId: row['project_id'] as string,
    studyId: row['study_id'] as string,
    sourceType: row['source_type'] as string,
    participantId: (row['participant_id'] as string | null) ?? null,
    text: row['content_text'] as string,
    studyGoal: (study?.['goal'] as string | null) ?? null,
    researchQuestions: (study?.['research_questions'] as string[] | null) ?? [],
    workspaceId: project?.['workspace_id'] as string,
  };
}

async function providerFor(supabase: SupabaseClient, workspaceId: string) {
  const settings = await loadAISettings(supabase, workspaceId);
  return getAIProvider(settings);
}

export async function runSuggestions(
  supabase: SupabaseClient,
  args: {
    sourceId: string;
    userId: string;
    kind: SuggestionKind;
    onStep?: OnStep;
    /**
     * R-Agent runs only: also read this source's quotes that wait for review, because the run
     * stops for one review of quotes, observations and themes together.
     */
    includeUnreviewed?: boolean;
  },
): Promise<SuggestionResult> {
  const source = await loadSource(supabase, args.sourceId);
  const provider = await providerFor(supabase, source.workspaceId);
  const result: SuggestionResult = {
    kind: args.kind,
    runIds: [],
    created: { evidence: 0, personalData: 0, observations: 0, tags: 0 },
    dropped: 0,
    costUsd: 0,
  };
  const ctx = {
    supabase,
    source,
    provider,
    userId: args.userId,
    result,
    step: stepper(args.onStep),
    engine: provider.name,
    includeUnreviewed: args.includeUnreviewed ?? false,
  };
  if (args.kind === 'evidence') await suggestEvidence(ctx);
  else if (args.kind === 'observations') await suggestObservations(ctx);
  else await suggestTags(ctx);
  return result;
}

interface RunContext {
  supabase: SupabaseClient;
  source: SourceContext;
  provider: ReturnType<typeof getAIProvider>;
  userId: string;
  result: SuggestionResult;
  step: ReturnType<typeof stepper>;
  /** The engine's name, for step labels. */
  engine: string;
  includeUnreviewed: boolean;
}

// Evidence and personal data ---------------------------------------------------------

async function suggestEvidence(ctx: RunContext) {
  const { supabase, source, provider, userId, result, step, engine } = ctx;

  // 1. What AI may read: the consent and sensitivity filter, per part of the source.
  const { segments, existing, flags } = await step(
    'access',
    'Checking what AI may read',
    async () => {
      const [segments, total, existing, flags] = await Promise.all([
        loadEligibleSegments(supabase, source.id),
        supabase
          .from('source_segments')
          .select('id', { count: 'exact', head: true })
          .eq('source_id', source.id)
          .then(({ count }) => count ?? 0),
        supabase
          .from('evidence')
          .select('start_offset, end_offset')
          .eq('source_id', source.id)
          .then(({ data, error }) => {
            if (error) throw new Error(error.message);
            return (data ?? []) as { start_offset: number | null; end_offset: number | null }[];
          }),
        supabase
          .from('pii_flags')
          .select('start_offset, end_offset, validation_status')
          .eq('source_id', source.id)
          .then(({ data, error }) => {
            if (error) throw new Error(error.message);
            return (data ?? []) as {
              start_offset: number;
              end_offset: number;
              validation_status: string;
            }[];
          }),
      ]);
      if (segments.length === 0) {
        throw new AIRunError(
          'ineligible_evidence',
          'Nothing in this source can be sent to AI. Check consent, the sensitive setting, or find speakers and sections first.',
        );
      }
      const all = Math.max(total, segments.length);
      if (all > segments.length) result.held = { parts: all - segments.length, total: all };
      return { segments, total: all, existing, flags };
    },
    ({ segments, total, flags }) => {
      const held = total - segments.length;
      const masked = flags.filter((f) => f.validation_status === 'accepted').length;
      return [
        held === 0
          ? `All ${plural(total, 'part')} of the source can be read.`
          : `${segments.length} of ${total} parts can be read; ${held} held back by consent or sensitivity.`,
        masked ? `${plural(masked, 'confirmed personal detail')} hidden first.` : null,
      ]
        .filter(Boolean)
        .join(' ');
    },
  );

  const sourceMap = createOffsetMap(source.text);
  const flagged = new Set(flags.map((f) => `${f.start_offset}:${f.end_offset}`));
  const taken = new Set(existing.map((e) => `${e.start_offset}:${e.end_offset}`));
  const confirmed = flags.filter((f) => f.validation_status === 'accepted');
  const speakers = new Set(
    segments.filter((s) => !s.isResearcher).map((s) => s.participantLabel ?? s.speaker),
  );

  // 2. Read: a pattern check for emails and phone numbers, then the engine, in batches.
  const all = batches(segments, provider.maxInputChars ?? MAX_CHARS_PER_RUN);
  const { runs, patternRows } = await step(
    'read',
    `Reading ${plural(segments.length, 'part')} with ${engine}`,
    async () => {
      const patternRows = segments.flatMap((seg) =>
        findPatternPii(seg.content).map((m) => {
          const { start, end } = toSourceOffsets(seg, m.start, m.end);
          return {
            project_id: source.projectId,
            source_id: source.id,
            category: m.category,
            content: m.text,
            start_offset: start,
            end_offset: end,
            detector: 'pattern',
            origin: 'human',
            ai_rationale:
              m.category === 'email'
                ? 'Looks like an email address.'
                : 'Looks like a phone number.',
            created_by: userId,
          };
        }),
      );
      const runs = [];
      for (const batch of all) {
        const input: AnalyzeSourceInput = {
          studyGoal: source.studyGoal,
          researchQuestions: source.researchQuestions,
          sourceType: source.sourceType,
          segments: batch.map((seg) => ({
            id: seg.segmentId,
            speaker: seg.speaker,
            isResearcher: seg.isResearcher,
            participant: seg.participantLabel,
            text: maskConfirmed(seg, confirmed),
          })),
        };
        const run = await runAITask(supabase, {
          projectId: source.projectId,
          userId,
          task: analyzeSourceV1,
          input,
          provider,
          sourceId: source.id,
        });
        result.runIds.push(run.runId);
        result.costUsd += run.usage.costUsd;
        runs.push({ batch, input, run });
      }
      return { runs, patternRows };
    },
    ({ runs, patternRows }) => {
      const quotes = runs.reduce((n, r) => n + r.run.output.quotes.length, 0);
      const pii =
        patternRows.length + runs.reduce((n, r) => n + r.run.output.personalData.length, 0);
      const who = [...speakers].filter(Boolean);
      return [
        who.length ? `Read what ${who.join(', ')} said.` : null,
        `Found ${plural(quotes, 'possible quote')} and ${plural(pii, 'possible personal detail')}.`,
      ]
        .filter(Boolean)
        .join(' ');
    },
  );

  // 3. Check: every quote must be the exact words of a participant, found in the source.
  const { evidenceRows, flagRows } = await step(
    'check',
    'Checking each quote against the source',
    async () => {
      const evidenceRows: Row[] = [];
      const flagRows: Row[] = patternRows.filter(
        (r) => !flagged.has(`${r.start_offset}:${r.end_offset}`),
      );
      let missed = 0;
      let already = 0;
      for (const { batch, input, run } of runs) {
        const byId = new Map(batch.map((s) => [s.segmentId, s]));
        for (const q of run.output.quotes) {
          const segId = segmentIdOf(input, q.segment);
          const seg = segId ? byId.get(segId) : undefined;
          const hit =
            seg && !seg.isResearcher
              ? locateQuote(seg.content, stripLabel(q.quote, seg.speaker))
              : null;
          if (!seg || !hit) {
            missed++;
            continue;
          }
          const { start, end } = toSourceOffsets(seg, hit.start, hit.end);
          const key = `${start}:${end}`;
          if (taken.has(key)) {
            already++;
            continue;
          }
          taken.add(key);
          evidenceRows.push({
            project_id: source.projectId,
            source_id: source.id,
            participant_id: seg.participantId ?? null,
            evidence_type: source.sourceType === 'survey_response' ? 'response' : 'quote',
            content: sliceCp(source.text, sourceMap, start, end),
            start_offset: start,
            end_offset: end,
            start_ms: seg.startMs,
            speaker: seg.speaker,
            origin: 'ai',
            validation_status: 'suggested',
            ai_rationale: q.why,
            ai_run_id: run.runId,
            created_by: userId,
          });
        }
        for (const p of run.output.personalData) {
          const segId = segmentIdOf(input, p.segment);
          const seg = segId ? byId.get(segId) : undefined;
          const hit = seg ? locateQuote(seg.content, p.text) : null;
          if (!seg || !hit) {
            missed++;
            continue;
          }
          const { start, end } = toSourceOffsets(seg, hit.start, hit.end);
          if (flagged.has(`${start}:${end}`)) continue;
          flagRows.push({
            project_id: source.projectId,
            source_id: source.id,
            category: p.category,
            content: sliceCp(source.text, sourceMap, start, end),
            start_offset: start,
            end_offset: end,
            detector: 'ai',
            origin: 'ai',
            ai_rationale: p.why,
            ai_run_id: run.runId,
            created_by: userId,
          });
        }
      }
      result.dropped += missed;
      return { evidenceRows, flagRows, missed, already };
    },
    ({ evidenceRows, missed, already }) =>
      [
        `${plural(evidenceRows.length, 'quote')} ${evidenceRows.length === 1 ? 'matches' : 'match'} the exact words.`,
        missed ? `${missed} didn't match and ${missed === 1 ? 'was' : 'were'} dropped.` : null,
        already ? `${already} ${already === 1 ? 'is' : 'are'} already evidence.` : null,
      ]
        .filter(Boolean)
        .join(' '),
  );

  // 4. Save as suggestions; nothing is research until a person accepts it.
  await step(
    'save',
    'Saving for your review',
    async () => {
      // One by one, so a single mismatch can't lose the whole batch.
      for (const row of evidenceRows) {
        const { error } = await supabase.from('evidence').insert(row);
        if (error) result.dropped++;
        else result.created.evidence++;
      }
      result.created.personalData += await insertFlags(supabase, flagRows, flagged);
    },
    () => reviewLine(result),
  );
}

/** "3 quotes and 1 personal detail are waiting in Suggestions." */
function reviewLine(result: SuggestionResult): string {
  const parts = [
    result.created.evidence ? plural(result.created.evidence, 'quote') : null,
    result.created.personalData ? plural(result.created.personalData, 'personal detail') : null,
    result.created.observations ? plural(result.created.observations, 'observation') : null,
    result.created.tags ? plural(result.created.tags, 'tag') : null,
  ].filter(Boolean) as string[];
  if (parts.length === 0) {
    return result.held
      ? `Nothing new to suggest. AI read ${result.held.total - result.held.parts} of ${result.held.total} parts; ${result.held.parts} were held back because of consent or sensitivity.`
      : 'Nothing new to suggest this time.';
  }
  const n =
    result.created.evidence +
    result.created.personalData +
    result.created.observations +
    result.created.tags;
  return `${parts.join(' and ')} ${n === 1 ? 'is' : 'are'} waiting in Suggestions. Nothing is saved as research until you accept it.`;
}

async function insertFlags(supabase: SupabaseClient, rows: Row[], flagged: Set<string>) {
  let n = 0;
  for (const row of rows) {
    const key = `${row['start_offset']}:${row['end_offset']}`;
    if (flagged.has(key)) continue;
    flagged.add(key);
    const { error } = await supabase.from('pii_flags').insert(row);
    if (!error) n++;
  }
  return n;
}

/** Splits segments into runs of at most MAX_CHARS_PER_RUN characters (and 600 segments). */
function batches(
  segments: EligibleSegment[],
  maxChars: number = MAX_CHARS_PER_RUN,
): EligibleSegment[][] {
  const out: EligibleSegment[][] = [];
  let current: EligibleSegment[] = [];
  let size = 0;
  for (const seg of segments) {
    if (current.length && (size + seg.content.length > maxChars || current.length >= 600)) {
      out.push(current);
      current = [];
      size = 0;
    }
    current.push(seg);
    size += seg.content.length;
  }
  if (current.length) out.push(current);
  return out;
}

/** A UTF-16 range inside a segment's text → code point offsets in the source. */
function toSourceOffsets(seg: EligibleSegment, start16: number, end16: number) {
  const map = createOffsetMap(seg.content);
  return {
    start: seg.startOffset + map.toCodePoint(start16),
    end: seg.startOffset + map.toCodePoint(end16),
  };
}

function sliceCp(
  text: string,
  map: ReturnType<typeof createOffsetMap>,
  start: number,
  end: number,
) {
  return text.slice(map.toUtf16(start), map.toUtf16(end));
}

function maskConfirmed(
  seg: EligibleSegment,
  confirmed: { start_offset: number; end_offset: number }[],
): string {
  const inside = confirmed.filter(
    (f) => f.start_offset >= seg.startOffset && f.end_offset <= seg.endOffset,
  );
  if (!inside.length) return seg.content;
  const map = createOffsetMap(seg.content);
  return maskRanges(
    seg.content,
    inside.map((f) => ({
      start: map.toUtf16(f.start_offset - seg.startOffset),
      end: map.toUtf16(f.end_offset - seg.startOffset),
    })),
  );
}

/** A quote the model started with the turn's "P04: " label. */
function stripLabel(quote: string, speaker: string | null): string {
  if (!speaker) return quote;
  const prefix = `${speaker}:`;
  const q = quote.trimStart();
  return q.startsWith(prefix) ? q.slice(prefix.length).trimStart() : quote;
}

// Observations -------------------------------------------------------------------------

/** Accepted evidence of this source that AI may read (for an R-Agent run, waiting ones too). */
async function acceptedEvidence(
  supabase: SupabaseClient,
  source: SourceContext,
  includeUnreviewed = false,
) {
  const eligible = await loadEligibleEvidence(supabase, source.projectId, source.studyId);
  const { data, error } = await supabase
    .from('evidence')
    .select('id')
    .eq('source_id', source.id)
    .in('validation_status', includeUnreviewed ? ['accepted', 'suggested'] : ['accepted']);
  if (error) throw new Error(error.message);
  const accepted = new Set((data ?? []).map((r) => r.id as string));
  return eligible
    .filter((e) => e.sourceId === source.id && accepted.has(e.evidenceId))
    .slice(0, 200);
}

async function suggestObservations(ctx: RunContext) {
  const { supabase, source, provider, userId, result, step, engine, includeUnreviewed } = ctx;

  const input = await step(
    'access',
    'Collecting the evidence you accepted',
    async () => {
      const evidence = await acceptedEvidence(supabase, source, includeUnreviewed);
      if (evidence.length === 0) {
        throw new AIRunError(
          'invalid_input',
          'Accept some evidence from this source first. Observations are suggested from accepted evidence.',
        );
      }
      // A run reads interview after interview: the same point from another person has to come up
      // again, because that is what makes a pattern. So only this source's own ones are skipped.
      const { data: existingRows } = await (
        includeUnreviewed
          ? supabase
              .from('observations')
              .select('content, evidence_links!inner(evidence!inner(source_id))')
              .eq('evidence_links.evidence.source_id', source.id)
          : supabase.from('observations').select('content')
      )
        .eq('project_id', source.projectId)
        .eq('study_id', source.studyId)
        .neq('validation_status', 'rejected')
        .limit(200);
      // Researcher notes on this source, through the consent filter and the study's switch.
      const notes = (await loadEligibleNotes(supabase, source.projectId, source.studyId))
        .filter((n) => n.sourceId === source.id)
        .slice(0, 100)
        .map((n) => ({
          at: n.startMs === null ? null : formatClock(n.startMs),
          text: n.content,
        }));
      const brief = await loadBriefForAi(supabase, source.projectId, source.studyId);
      return {
        studyGoal: source.studyGoal,
        researchQuestions: source.researchQuestions,
        existing: (existingRows ?? []).map((r) => r.content as string),
        ...(notes.length ? { notes } : {}),
        ...(brief ? { brief } : {}),
        evidence: evidence.map((e) => ({
          id: e.evidenceId,
          participant: e.participantLabel,
          text: e.content,
        })),
      };
    },
    (i) => {
      const who = [...new Set(i.evidence.map((e) => e.participant).filter(Boolean))];
      return `${plural(i.evidence.length, 'accepted quote')}${who.length ? ` from ${who.join(', ')}` : ''} can be read.${i.existing.length ? ` ${plural(i.existing.length, 'existing observation')} won't be repeated.` : ''}`;
    },
  );

  const run = await step(
    'read',
    `Looking for patterns with ${engine}`,
    async () => {
      const run = await runAITask(supabase, {
        projectId: source.projectId,
        userId,
        task: extractObservationsV2,
        input,
        provider,
      });
      result.runIds.push(run.runId);
      result.costUsd += run.usage.costUsd;
      return run;
    },
    (run) => `Found ${plural(run.output.observations.length, 'possible observation')}.`,
  );

  const grounded = await step(
    'check',
    'Checking each one rests on your evidence',
    async () =>
      run.output.observations
        .map((o) => ({ o, evidenceIds: observationEvidenceIds(o, input) }))
        .filter((x) => {
          if (x.evidenceIds.length > 0) return true;
          result.dropped++;
          return false;
        }),
    (list) => {
      const quotes = new Set(list.flatMap((x) => x.evidenceIds)).size;
      const dropped = run.output.observations.length - list.length;
      return `${plural(list.length, 'observation')} ${list.length === 1 ? 'cites' : 'cite'} ${plural(quotes, 'accepted quote')}.${dropped ? ` ${dropped} without evidence ${dropped === 1 ? 'was' : 'were'} dropped.` : ''}`;
    },
  );

  await step(
    'save',
    'Saving for your review',
    async () => {
      for (const { o, evidenceIds } of grounded) {
        const id = crypto.randomUUID();
        // How it relates to the brief; anything the model made up is dropped here.
        const briefTag = input.brief ? validateBriefTag(o, input.brief) : null;
        const { error } = await supabase.from('observations').insert({
          id,
          project_id: source.projectId,
          study_id: source.studyId,
          kind: o.kind,
          content: o.content,
          origin: 'ai',
          validation_status: 'suggested',
          ai_rationale:
            o.usedNotes && input.notes?.length ? `${o.why} (From researcher notes.)` : o.why,
          ai_run_id: run.runId,
          ai_original: {
            kind: o.kind,
            content: o.content,
            ...(briefTag ? { brief: briefTag } : {}),
          },
          created_by: userId,
        });
        if (error) {
          result.dropped++;
          continue;
        }
        const { error: linkError } = await supabase.from('evidence_links').insert(
          evidenceIds.map((evidenceId) => ({
            project_id: source.projectId,
            evidence_id: evidenceId,
            observation_id: id,
            stance: 'supports',
            origin: 'ai',
            validation_status: 'suggested',
            ai_rationale: o.why,
            ai_run_id: run.runId,
            created_by: userId,
          })),
        );
        if (linkError) {
          await supabase.from('observations').delete().eq('id', id);
          result.dropped++;
          continue;
        }
        result.created.observations++;
      }
    },
    () => reviewLine(result),
  );
}

// Tags -------------------------------------------------------------------------------

async function suggestTags(ctx: RunContext) {
  const { supabase, source, provider, userId, result, step, engine } = ctx;

  const { input, tags, tagsOn } = await step(
    'access',
    'Collecting the evidence you accepted',
    async () => {
      const evidence = await acceptedEvidence(supabase, source);
      if (evidence.length === 0) {
        throw new AIRunError('invalid_input', 'Accept some evidence from this source first.');
      }
      const [{ data: tagRows, error: tagError }, { data: assigned, error: assignedError }] =
        await Promise.all([
          supabase
            .from('tags')
            .select('id, name, category')
            .eq('project_id', source.projectId)
            .limit(300),
          supabase
            .from('tag_assignments')
            .select('evidence_id, validation_status, tags(name)')
            .in(
              'evidence_id',
              evidence.map((e) => e.evidenceId),
            ),
        ]);
      if (tagError) throw new Error(tagError.message);
      if (assignedError) throw new Error(assignedError.message);
      const tags = (tagRows ?? []) as { id: string; name: string; category: string }[];
      const tagsOn = new Map<string, string[]>();
      for (const a of (assigned ?? []) as Row[]) {
        const name = (a['tags'] as Row | null)?.['name'] as string | undefined;
        if (!name) continue;
        const list = tagsOn.get(a['evidence_id'] as string) ?? [];
        list.push(name);
        tagsOn.set(a['evidence_id'] as string, list);
      }
      const input = {
        studyGoal: source.studyGoal,
        existingTags: tags.map((t) => ({
          name: t.name,
          category: t.category as (typeof TAG_CATEGORIES)[number],
        })),
        evidence: evidence.map((e) => ({
          id: e.evidenceId,
          text: e.content,
          tags: tagsOn.get(e.evidenceId) ?? [],
        })),
      };
      return { input, tags, tagsOn };
    },
    ({ input }) =>
      `${plural(input.evidence.length, 'accepted quote')} can be read. ${
        input.existingTags.length
          ? `Your ${plural(input.existingTags.length, 'tag')} come first.`
          : 'No tags in this project yet.'
      }`,
  );

  const run = await step(
    'read',
    `Matching quotes to tags with ${engine}`,
    async () => {
      const run = await runAITask(supabase, {
        projectId: source.projectId,
        userId,
        task: suggestTagsV1,
        input,
        provider,
      });
      result.runIds.push(run.runId);
      result.costUsd += run.usage.costUsd;
      return run;
    },
    (run) => `Found ${plural(run.output.tags.length, 'possible tag')}.`,
  );

  const picks = await step(
    'check',
    'Skipping tags a quote already has',
    async () => {
      const seen = new Map(tagsOn);
      return run.output.tags.flatMap((t) => {
        const evidenceId = evidenceIdOfTag(t, input);
        const name = t.tag.trim();
        if (
          !evidenceId ||
          !name ||
          (seen.get(evidenceId) ?? []).some((n) => n.toLowerCase() === name.toLowerCase())
        ) {
          result.dropped++;
          return [];
        }
        seen.set(evidenceId, [...(seen.get(evidenceId) ?? []), name]);
        return [{ t, evidenceId, name }];
      });
    },
    (list) => {
      const known = new Set(tags.map((t) => t.name.toLowerCase()));
      const fresh = new Set(
        list.filter((p) => !known.has(p.name.toLowerCase())).map((p) => p.name.toLowerCase()),
      ).size;
      return `${plural(list.length, 'tag')} to suggest${fresh ? `, ${plural(fresh, 'new tag')}` : ', all from your tags'}.`;
    },
  );

  await step(
    'save',
    'Saving for your review',
    async () => {
      const byName = new Map(tags.map((t) => [t.name.toLowerCase(), t.id]));
      for (const { t, evidenceId, name } of picks) {
        let tagId = byName.get(name.toLowerCase());
        if (!tagId) {
          const { data, error } = await supabase
            .from('tags')
            .insert({
              project_id: source.projectId,
              name,
              category: t.category,
              origin: 'ai',
              created_by: userId,
            })
            .select('id')
            .single();
          if (error || !data) {
            result.dropped++;
            continue;
          }
          tagId = data.id as string;
          byName.set(name.toLowerCase(), tagId);
        }
        const { error } = await supabase.from('tag_assignments').insert({
          project_id: source.projectId,
          tag_id: tagId,
          evidence_id: evidenceId,
          origin: 'ai',
          validation_status: 'suggested',
          ai_rationale: t.why,
          ai_run_id: run.runId,
          created_by: userId,
        });
        if (error) result.dropped++;
        else result.created.tags++;
      }
    },
    () => reviewLine(result),
  );
}
