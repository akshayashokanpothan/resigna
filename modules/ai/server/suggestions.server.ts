import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createOffsetMap } from '@/shared/utils/text-offsets';
import { getAIProvider } from '../providers';
import {
  loadAISettings,
  loadEligibleEvidence,
  loadEligibleSegments,
} from '../repositories/ai.repository';
import { analyzeSourceV1, segmentIdOf, type AnalyzeSourceInput } from '../tasks/analyze-source.v1';
import { extractObservationsV2, observationEvidenceIds } from '../tasks/extract-observations.v2';
import { evidenceIdOfTag, suggestTagsV1, TAG_CATEGORIES } from '../tasks/suggest-tags.v1';
import { locateQuote } from '../text/locate';
import { findPatternPii, maskRanges } from '../text/pii-patterns';
import type { EligibleSegment } from '../types';
import { AIRunError } from './pipeline';
import { runAITask } from './run-task.server';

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
  costUsd: number;
}

type Row = Record<string, unknown>;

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
  const provider = getAIProvider(settings);
  if (!provider) {
    throw new AIRunError('provider_failed', 'AI isn’t set up on this server yet.');
  }
  return provider;
}

export async function runSuggestions(
  supabase: SupabaseClient,
  args: { sourceId: string; userId: string; kind: SuggestionKind },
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
  const ctx = { supabase, source, provider, userId: args.userId, result };
  if (args.kind === 'evidence') await suggestEvidence(ctx);
  else if (args.kind === 'observations') await suggestObservations(ctx);
  else await suggestTags(ctx);
  return result;
}

interface RunContext {
  supabase: SupabaseClient;
  source: SourceContext;
  provider: NonNullable<ReturnType<typeof getAIProvider>>;
  userId: string;
  result: SuggestionResult;
}

// Evidence and personal data ---------------------------------------------------------

async function suggestEvidence({ supabase, source, provider, userId, result }: RunContext) {
  const [segments, existing, flags] = await Promise.all([
    loadEligibleSegments(supabase, source.id),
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

  const sourceMap = createOffsetMap(source.text);
  const flagged = new Set(flags.map((f) => `${f.start_offset}:${f.end_offset}`));
  const taken = new Set(existing.map((e) => `${e.start_offset}:${e.end_offset}`));
  const confirmed = flags.filter((f) => f.validation_status === 'accepted');

  // 1. Pattern check (no AI): emails and phone numbers anywhere in eligible segments.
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
          m.category === 'email' ? 'Looks like an email address.' : 'Looks like a phone number.',
        created_by: userId,
      };
    }),
  );
  result.created.personalData += await insertFlags(
    supabase,
    patternRows.filter((r) => !flagged.has(`${r.start_offset}:${r.end_offset}`)),
    flagged,
  );

  // 2. AI, in batches of whole segments. Confirmed personal data is masked first.
  for (const batch of batches(segments)) {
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
    const byId = new Map(batch.map((s) => [s.segmentId, s]));

    const evidenceRows: Row[] = [];
    for (const q of run.output.quotes) {
      const segId = segmentIdOf(input, q.segment);
      const seg = segId ? byId.get(segId) : undefined;
      if (!seg || seg.isResearcher) {
        result.dropped++;
        continue;
      }
      const quote = stripLabel(q.quote, seg.speaker);
      const hit = locateQuote(seg.content, quote);
      if (!hit) {
        result.dropped++;
        continue;
      }
      const { start, end } = toSourceOffsets(seg, hit.start, hit.end);
      const key = `${start}:${end}`;
      if (taken.has(key)) continue;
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
    if (evidenceRows.length) {
      // One by one, so a single mismatch can't lose the whole batch.
      for (const row of evidenceRows) {
        const { error } = await supabase.from('evidence').insert(row);
        if (error) result.dropped++;
        else result.created.evidence++;
      }
    }

    const flagRows: Row[] = [];
    for (const p of run.output.personalData) {
      const segId = segmentIdOf(input, p.segment);
      const seg = segId ? byId.get(segId) : undefined;
      const hit = seg ? locateQuote(seg.content, p.text) : null;
      if (!seg || !hit) {
        result.dropped++;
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
    result.created.personalData += await insertFlags(supabase, flagRows, flagged);
  }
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
function batches(segments: EligibleSegment[]): EligibleSegment[][] {
  const out: EligibleSegment[][] = [];
  let current: EligibleSegment[] = [];
  let size = 0;
  for (const seg of segments) {
    if (
      current.length &&
      (size + seg.content.length > MAX_CHARS_PER_RUN || current.length >= 600)
    ) {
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

/** Accepted evidence of this source that AI may read, with its participant label. */
async function acceptedEvidence(supabase: SupabaseClient, source: SourceContext) {
  const eligible = await loadEligibleEvidence(supabase, source.projectId, source.studyId);
  const { data, error } = await supabase
    .from('evidence')
    .select('id, validation_status')
    .eq('source_id', source.id)
    .eq('validation_status', 'accepted');
  if (error) throw new Error(error.message);
  const accepted = new Set((data ?? []).map((r) => r.id as string));
  return eligible
    .filter((e) => e.sourceId === source.id && accepted.has(e.evidenceId))
    .slice(0, 200);
}

async function suggestObservations({ supabase, source, provider, userId, result }: RunContext) {
  const evidence = await acceptedEvidence(supabase, source);
  if (evidence.length === 0) {
    throw new AIRunError(
      'invalid_input',
      'Accept some evidence from this source first. Observations are suggested from accepted evidence.',
    );
  }
  const { data: existingRows } = await supabase
    .from('observations')
    .select('content')
    .eq('project_id', source.projectId)
    .eq('study_id', source.studyId)
    .neq('validation_status', 'rejected')
    .limit(200);
  const input = {
    studyGoal: source.studyGoal,
    researchQuestions: source.researchQuestions,
    existing: (existingRows ?? []).map((r) => r.content as string),
    evidence: evidence.map((e) => ({
      id: e.evidenceId,
      participant: e.participantLabel,
      text: e.content,
    })),
  };
  const run = await runAITask(supabase, {
    projectId: source.projectId,
    userId,
    task: extractObservationsV2,
    input,
    provider,
  });
  result.runIds.push(run.runId);
  result.costUsd += run.usage.costUsd;

  for (const o of run.output.observations) {
    const evidenceIds = observationEvidenceIds(o, input);
    if (evidenceIds.length === 0) {
      result.dropped++;
      continue;
    }
    const id = crypto.randomUUID();
    const { error } = await supabase.from('observations').insert({
      id,
      project_id: source.projectId,
      study_id: source.studyId,
      kind: o.kind,
      content: o.content,
      origin: 'ai',
      validation_status: 'suggested',
      ai_rationale: o.why,
      ai_run_id: run.runId,
      ai_original: { kind: o.kind, content: o.content },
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
}

// Tags -------------------------------------------------------------------------------

async function suggestTags({ supabase, source, provider, userId, result }: RunContext) {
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
  const run = await runAITask(supabase, {
    projectId: source.projectId,
    userId,
    task: suggestTagsV1,
    input,
    provider,
  });
  result.runIds.push(run.runId);
  result.costUsd += run.usage.costUsd;

  const byName = new Map(tags.map((t) => [t.name.toLowerCase(), t.id]));
  for (const t of run.output.tags) {
    const evidenceId = evidenceIdOfTag(t, input);
    const name = t.tag.trim();
    if (
      !evidenceId ||
      !name ||
      (tagsOn.get(evidenceId) ?? []).some((n) => n.toLowerCase() === name.toLowerCase())
    ) {
      result.dropped++;
      continue;
    }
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
    else {
      result.created.tags++;
      tagsOn.set(evidenceId, [...(tagsOn.get(evidenceId) ?? []), name]);
    }
  }
}
