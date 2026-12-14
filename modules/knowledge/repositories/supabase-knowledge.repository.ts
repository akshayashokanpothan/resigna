import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import type {
  BoardSuggestion,
  CreateEvidenceInput,
  Evidence,
  EvidenceUsage,
  EvidenceWithSource,
  Observation,
  ObservationInput,
  PiiFlag,
  SourceSuggestions,
  TagSuggestion,
  SourceSegment,
  SourceSpeaker,
  Tag,
  TagCategory,
  Theme,
  PatternQuote,
  ProjectOverview,
  Decision,
  DecisionInput,
  DecisionStatus,
  InsightRisk,
  KnowledgeSearchResults,
  Opportunity,
  OpportunityInput,
  OpportunityKind,
  OpportunityPriority,
  Origin,
  ValidationStatus,
  RelatedItem,
  WorkspaceSignal,
  ResearchSignal,
  Insight,
  InsightInput,
  InsightQuote,
} from '../types/knowledge.types';

type Row = Record<string, unknown>;

function fail(code: ErrorCode, error: PostgrestError | Error | { message: string }): never {
  throw new AppError({ code, message: error.message, cause: error });
}

const EVIDENCE_COLUMNS =
  'id, project_id, source_id, participant_id, evidence_type, content, start_offset, end_offset, start_ms, speaker, origin, created_by, validation_status, ai_rationale, created_at, tag_assignments(validation_status, tags(id, name, category, color)), evidence_links(observation_id, validation_status)';

function mapTag(row: Row): Tag {
  return {
    id: row['id'] as string,
    name: row['name'] as string,
    category: row['category'] as TagCategory,
    color: (row['color'] as string | null) ?? null,
  };
}

/** Accepted tags only; AI-suggested tags wait in the suggestions panel. */
function tagsOf(row: Row): Tag[] {
  return ((row['tag_assignments'] as Row[] | null) ?? [])
    .filter((a) => (a['validation_status'] ?? 'accepted') === 'accepted')
    .map((a) => a['tags'] as Row | null)
    .filter((t): t is Row => !!t)
    .map(mapTag)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function mapEvidence(row: Row): Evidence {
  return {
    id: row['id'] as string,
    projectId: row['project_id'] as string,
    sourceId: row['source_id'] as string,
    participantId: (row['participant_id'] as string | null) ?? null,
    evidenceType: row['evidence_type'] as Evidence['evidenceType'],
    content: row['content'] as string,
    startOffset: (row['start_offset'] as number | null) ?? null,
    endOffset: (row['end_offset'] as number | null) ?? null,
    startMs: (row['start_ms'] as number | null) ?? null,
    speaker: (row['speaker'] as string | null) ?? null,
    origin: row['origin'] as Evidence['origin'],
    createdBy: (row['created_by'] as string | null) ?? null,
    validationStatus: row['validation_status'] as Evidence['validationStatus'],
    aiRationale: (row['ai_rationale'] as string | null) ?? null,
    createdAt: row['created_at'] as string,
    tags: tagsOf(row),
    observationIds: ((row['evidence_links'] as Row[] | null) ?? [])
      .filter((l) => (l['validation_status'] ?? 'accepted') === 'accepted')
      .map((l) => l['observation_id'] as string | null)
      .filter((id): id is string => !!id),
  };
}

function mapSegment(row: Row): SourceSegment {
  return {
    id: row['id'] as string,
    ordinal: row['ordinal'] as number,
    kind: row['kind'] as SourceSegment['kind'],
    startOffset: row['start_offset'] as number,
    endOffset: row['end_offset'] as number,
    speaker: (row['speaker'] as string | null) ?? null,
    startMs: (row['start_ms'] as number | null) ?? null,
    endMs: (row['end_ms'] as number | null) ?? null,
    pageNumber: (row['page_number'] as number | null) ?? null,
    fields: (row['fields'] as Record<string, string> | null) ?? null,
  };
}

function mapObservation(row: Row): Observation {
  return {
    id: row['id'] as string,
    projectId: row['project_id'] as string,
    studyId: (row['study_id'] as string | null) ?? null,
    kind: (row['kind'] as Observation['kind']) ?? null,
    content: row['content'] as string,
    origin: row['origin'] as Observation['origin'],
    createdBy: (row['created_by'] as string | null) ?? null,
    validationStatus: row['validation_status'] as Observation['validationStatus'],
    aiRationale: (row['ai_rationale'] as string | null) ?? null,
    briefTag:
      ((row['ai_original'] as Row | null)?.['brief'] as Observation['briefTag'] | undefined) ??
      null,
    createdAt: row['created_at'] as string,
    tags: tagsOf(row),
    evidence: ((row['evidence_links'] as Row[] | null) ?? []).flatMap((l) => {
      const e = l['evidence'] as Row | null;
      if (!e || l['validation_status'] === 'rejected') return [];
      const source = e['research_sources'] as Row | null;
      return [
        {
          linkId: l['id'] as string,
          evidenceId: e['id'] as string,
          content: e['content'] as string,
          sourceId: e['source_id'] as string,
          sourceTitle: (source?.['title'] as string | undefined) ?? 'Source',
          participantId:
            (e['participant_id'] as string | null) ??
            (source?.['participant_id'] as string | null) ??
            null,
          stance: l['stance'] as Observation['evidence'][number]['stance'],
        },
      ];
    }),
  };
}

function mapTheme(row: Row): Theme {
  return {
    id: row['id'] as string,
    projectId: row['project_id'] as string,
    name: row['name'] as string,
    description: (row['description'] as string | null) ?? null,
    origin: row['origin'] as Theme['origin'],
    createdBy: (row['created_by'] as string | null) ?? null,
    validationStatus: row['validation_status'] as Theme['validationStatus'],
    aiRationale: (row['ai_rationale'] as string | null) ?? null,
    createdAt: row['created_at'] as string,
    members: ((row['theme_observations'] as Row[] | null) ?? [])
      .filter((m) => m['validation_status'] !== 'rejected')
      .map((m) => ({
        observationId: m['observation_id'] as string,
        position: (m['position'] as number | null) ?? 0,
        origin: m['origin'] as Theme['origin'],
        validationStatus: m['validation_status'] as Theme['validationStatus'],
        aiRationale: (m['ai_rationale'] as string | null) ?? null,
      }))
      .sort((a, b) => a.position - b.position),
  };
}

function mapInsight(row: Row): Insight {
  const links = ((row['evidence_links'] as Row[] | null) ?? []).filter(
    (l) => l['validation_status'] !== 'rejected' && l['evidence'],
  );
  const quote = (l: Row): InsightQuote => {
    const e = l['evidence'] as Row;
    const source = e['research_sources'] as Row | null;
    return {
      linkId: l['id'] as string,
      evidenceId: e['id'] as string,
      content: e['content'] as string,
      sourceId: e['source_id'] as string,
      sourceTitle: (source?.['title'] as string | undefined) ?? 'Source',
      participantId:
        (e['participant_id'] as string | null) ??
        (source?.['participant_id'] as string | null) ??
        null,
      studyId: (source?.['study_id'] as string | null | undefined) ?? null,
      studyTitle: ((source?.['studies'] as Row | null)?.['title'] as string | undefined) ?? null,
    };
  };
  return {
    id: row['id'] as string,
    projectId: row['project_id'] as string,
    statement: row['statement'] as string,
    confidence: (row['confidence'] as Insight['confidence']) ?? null,
    confidenceBasis: (row['confidence_basis'] as string | null) ?? null,
    origin: row['origin'] as Insight['origin'],
    createdBy: (row['created_by'] as string | null) ?? null,
    validationStatus: row['validation_status'] as Insight['validationStatus'],
    aiRationale: (row['ai_rationale'] as string | null) ?? null,
    createdAt: row['created_at'] as string,
    themes: ((row['insight_themes'] as Row[] | null) ?? [])
      .map((l) => l['themes'] as Row | null)
      .filter((t): t is Row => !!t)
      .map((t) => ({ id: t['id'] as string, name: t['name'] as string })),
    supports: links.filter((l) => l['stance'] === 'supports').map(quote),
    contradicts: links.filter((l) => l['stance'] === 'contradicts').map(quote),
  };
}

/** The words ts_headline marked [[like this]], once each, in the order they first appear. */
export function markedWords(text: string): string[] {
  const seen = new Set<string>();
  for (const m of text.matchAll(/\[\[(.+?)\]\]/g)) {
    const word = m[1]!.trim().toLowerCase();
    if (word) seen.add(word);
  }
  return [...seen];
}

function mapSignal(row: Row): ResearchSignal {
  const links = ((row['research_signal_evidence'] as Row[] | null) ?? [])
    .filter((l) => l['evidence'])
    .sort((a, b) => (a['position'] as number) - (b['position'] as number));
  const quote = (l: Row): PatternQuote => {
    const e = l['evidence'] as Row;
    const source = e['research_sources'] as Row | null;
    return {
      evidenceId: e['id'] as string,
      content: e['content'] as string,
      sourceId: e['source_id'] as string,
      sourceTitle: (source?.['title'] as string | undefined) ?? 'Source',
      participantId:
        (e['participant_id'] as string | null) ??
        (source?.['participant_id'] as string | null) ??
        null,
    };
  };
  return {
    id: row['id'] as string,
    projectId: row['project_id'] as string,
    kind: ((row['kind'] as string | undefined) ?? 'pattern') as ResearchSignal['kind'],
    topic: row['topic'] as string,
    rationale: row['rationale'] as string,
    status: row['status'] as ResearchSignal['status'],
    sourceCount: row['source_count'] as number,
    totalSources: row['total_sources'] as number,
    participantCount: row['participant_count'] as number,
    totalParticipants: row['total_participants'] as number,
    themeId: (row['theme_id'] as string | null) ?? null,
    createdAt: row['created_at'] as string,
    supports: links.filter((l) => l['stance'] === 'supports').map(quote),
    contradicts: links.filter((l) => l['stance'] === 'contradicts').map(quote),
  };
}

const SIGNAL_COLUMNS =
  'id, project_id, kind, topic, rationale, status, source_count, total_sources, participant_count, total_participants, theme_id, created_at, research_signal_evidence(stance, position, evidence(id, content, source_id, participant_id, research_sources(title, participant_id)))';

const INSIGHT_COLUMNS =
  'id, project_id, statement, confidence, confidence_basis, origin, created_by, validation_status, ai_rationale, created_at, insight_themes(themes(id, name)), evidence_links(id, stance, validation_status, evidence(id, content, source_id, participant_id, research_sources(title, participant_id, study_id, studies(title))))';

const THEME_COLUMNS =
  'id, project_id, name, description, origin, created_by, validation_status, ai_rationale, created_at, theme_observations(observation_id, position, origin, validation_status, ai_rationale)';

const OBSERVATION_COLUMNS =
  'id, project_id, study_id, kind, content, origin, created_by, validation_status, ai_rationale, ai_original, created_at, tag_assignments(validation_status, tags(id, name, category, color)), evidence_links(id, stance, validation_status, evidence(id, content, source_id, participant_id, research_sources(title, participant_id)))';

/** Evidence, observations, tags and source structure. RLS scopes every call. */
export class SupabaseKnowledgeRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  // Source structure ---------------------------------------------------------

  async listSegments(sourceId: string): Promise<SourceSegment[]> {
    const all: SourceSegment[] = [];
    // PostgREST returns at most 1000 rows per request; long transcripts have more segments.
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.supabase
        .from('source_segments')
        .select(
          'id, ordinal, kind, start_offset, end_offset, speaker, start_ms, end_ms, page_number, fields',
        )
        .eq('source_id', sourceId)
        .order('ordinal')
        .range(from, from + 999);
      if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
      all.push(...(data ?? []).map((r) => mapSegment(r as Row)));
      if (!data || data.length < 1000) return all;
    }
  }

  async listSpeakers(sourceId: string): Promise<SourceSpeaker[]> {
    const { data, error } = await this.supabase
      .from('source_speakers')
      .select(
        'source_id, speaker, participant_id, is_researcher, researcher_user_id, researcher_name, segment_count',
      )
      .eq('source_id', sourceId)
      .order('segment_count', { ascending: false });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return (data ?? []).map((r) => ({
      sourceId: r.source_id as string,
      speaker: r.speaker as string,
      participantId: (r.participant_id as string | null) ?? null,
      isResearcher: Boolean(r.is_researcher),
      researcherUserId: (r.researcher_user_id as string | null) ?? null,
      researcherName: (r.researcher_name as string | null) ?? null,
      segmentCount: r.segment_count as number,
    }));
  }

  /**
   * Says who a speaker is. Evidence already taken from that speaker's turns is
   * re-attributed too (attribution is the one thing evidence allows to change).
   */
  async updateSpeaker(
    projectId: string,
    sourceId: string,
    speaker: string,
    who: {
      participantId: string | null;
      isResearcher: boolean;
      researcherUserId?: string | null;
      researcherName?: string | null;
    },
  ): Promise<void> {
    const { error } = await this.supabase
      .from('source_speakers')
      .update({
        participant_id: who.participantId,
        is_researcher: who.isResearcher,
        researcher_user_id: who.isResearcher ? (who.researcherUserId ?? null) : null,
        researcher_name: who.isResearcher ? (who.researcherName ?? null) : null,
      })
      .eq('source_id', sourceId)
      .eq('speaker', speaker);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    const { error: evidenceError } = await this.supabase
      .from('evidence')
      .update({ participant_id: who.participantId })
      .eq('project_id', projectId)
      .eq('source_id', sourceId)
      .eq('speaker', speaker);
    if (evidenceError) fail(ErrorCode.RESEARCH_SAVE_FAILED, evidenceError);
  }

  // Evidence -----------------------------------------------------------------

  async listEvidenceForSource(sourceId: string): Promise<Evidence[]> {
    const { data, error } = await this.supabase
      .from('evidence')
      .select(EVIDENCE_COLUMNS)
      .eq('source_id', sourceId)
      .order('start_offset', { ascending: true, nullsFirst: false });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return (data ?? []).map((r) => mapEvidence(r as Row));
  }

  /** Evidence attributed to a participant: directly, or through a source that is theirs. */
  async listEvidenceForParticipant(
    projectId: string,
    participantId: string,
  ): Promise<EvidenceWithSource[]> {
    const columns = `${EVIDENCE_COLUMNS}, research_sources!inner(title, study_id, participant_id)`;
    const [direct, viaSource] = await Promise.all([
      this.supabase
        .from('evidence')
        .select(columns)
        .eq('project_id', projectId)
        .eq('validation_status', 'accepted')
        .eq('participant_id', participantId),
      this.supabase
        .from('evidence')
        .select(columns)
        .eq('project_id', projectId)
        .eq('validation_status', 'accepted')
        .is('participant_id', null)
        .eq('research_sources.participant_id', participantId),
    ]);
    if (direct.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, direct.error);
    if (viaSource.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, viaSource.error);
    return [...(direct.data ?? []), ...(viaSource.data ?? [])]
      .map((r) => {
        const row = r as Row;
        const source = row['research_sources'] as Row;
        return {
          ...mapEvidence(row),
          sourceTitle: source['title'] as string,
          studyId: source['study_id'] as string,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createEvidence(input: CreateEvidenceInput): Promise<Evidence> {
    const { data, error } = await this.supabase
      .from('evidence')
      .insert({
        project_id: input.projectId,
        source_id: input.sourceId,
        participant_id: input.participantId,
        evidence_type: input.evidenceType,
        content: input.content,
        start_offset: input.startOffset,
        end_offset: input.endOffset,
        start_ms: input.startMs,
        speaker: input.speaker,
        created_by: input.createdBy,
      })
      .select(EVIDENCE_COLUMNS)
      .single();
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    return mapEvidence(data as Row);
  }

  async deleteEvidence(id: string): Promise<void> {
    const { error } = await this.supabase.from('evidence').delete().eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async evidenceUsage(evidenceId: string): Promise<EvidenceUsage[]> {
    const { data, error } = await this.supabase.rpc('evidence_usage', {
      p_evidence_id: evidenceId,
    });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return ((data ?? []) as Row[]).map((r) => ({
      targetType: r['target_type'] as EvidenceUsage['targetType'],
      targetId: r['target_id'] as string,
      label: r['label'] as string,
      stance: (r['stance'] as string | null) ?? null,
      via: r['via'] as EvidenceUsage['via'],
    }));
  }

  // Observations -------------------------------------------------------------

  async listObservations(projectId: string): Promise<Observation[]> {
    const { data, error } = await this.supabase
      .from('observations')
      .select(OBSERVATION_COLUMNS)
      .eq('project_id', projectId)
      .eq('validation_status', 'accepted')
      .order('created_at', { ascending: false });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return (data ?? []).map((r) => mapObservation(r as Row));
  }

  /** A new observation grounded in the given evidence (supporting links). */
  async createObservation(args: {
    projectId: string;
    studyId: string | null;
    createdBy: string;
    input: ObservationInput;
    evidenceIds: string[];
  }): Promise<Observation> {
    const id = crypto.randomUUID();
    const { error } = await this.supabase.from('observations').insert({
      id,
      project_id: args.projectId,
      study_id: args.studyId,
      kind: args.input.kind,
      content: args.input.content,
      created_by: args.createdBy,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    if (args.evidenceIds.length > 0) {
      await this.linkEvidence(args.projectId, id, args.evidenceIds, args.createdBy);
    }
    const { data, error: loadError } = await this.supabase
      .from('observations')
      .select(OBSERVATION_COLUMNS)
      .eq('id', id)
      .single();
    if (loadError) fail(ErrorCode.RESEARCH_LOAD_FAILED, loadError);
    return mapObservation(data as Row);
  }

  async updateObservation(id: string, input: ObservationInput): Promise<void> {
    const { error } = await this.supabase
      .from('observations')
      .update({ kind: input.kind, content: input.content })
      .eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async deleteObservation(id: string): Promise<void> {
    const { error } = await this.supabase.from('observations').delete().eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async linkEvidence(
    projectId: string,
    observationId: string,
    evidenceIds: string[],
    createdBy: string,
    stance: 'supports' | 'contradicts' | 'context' = 'supports',
  ): Promise<void> {
    const { error } = await this.supabase.from('evidence_links').upsert(
      evidenceIds.map((evidenceId) => ({
        project_id: projectId,
        evidence_id: evidenceId,
        observation_id: observationId,
        stance,
        created_by: createdBy,
      })),
      {
        onConflict: 'evidence_id,observation_id,theme_id,insight_id,opportunity_id,decision_id',
        ignoreDuplicates: true,
      },
    );
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async unlinkEvidence(linkId: string): Promise<void> {
    const { error } = await this.supabase.from('evidence_links').delete().eq('id', linkId);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  // Tags ---------------------------------------------------------------------

  async listTags(projectId: string): Promise<Tag[]> {
    const { data, error } = await this.supabase
      .from('tags')
      .select('id, name, category, color')
      .eq('project_id', projectId)
      .order('name');
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return (data ?? []).map((r) => mapTag(r as Row));
  }

  async createTag(
    projectId: string,
    createdBy: string,
    input: { name: string; category: TagCategory },
  ): Promise<Tag> {
    const { data, error } = await this.supabase
      .from('tags')
      .insert({
        project_id: projectId,
        name: input.name,
        category: input.category,
        created_by: createdBy,
      })
      .select('id, name, category, color')
      .single();
    if (error) {
      if (error.code === '23505') fail(ErrorCode.TAG_NAME_TAKEN, error);
      fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    }
    return mapTag(data as Row);
  }

  async assignTag(args: {
    projectId: string;
    tagId: string;
    createdBy: string;
    target: { evidenceId: string } | { observationId: string };
  }): Promise<void> {
    const { error } = await this.supabase.from('tag_assignments').insert({
      project_id: args.projectId,
      tag_id: args.tagId,
      created_by: args.createdBy,
      ...('evidenceId' in args.target
        ? { evidence_id: args.target.evidenceId }
        : { observation_id: args.target.observationId }),
    });
    if (error && error.code !== '23505') fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async unassignTag(args: {
    tagId: string;
    target: { evidenceId: string } | { observationId: string };
  }): Promise<void> {
    let query = this.supabase.from('tag_assignments').delete().eq('tag_id', args.tagId);
    query =
      'evidenceId' in args.target
        ? query.eq('evidence_id', args.target.evidenceId)
        : query.eq('observation_id', args.target.observationId);
    const { error } = await query;
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  // AI suggestions (Phase 4a) ------------------------------------------------

  /** Personal-data flags in a source that aren't dismissed. */
  async listPiiFlags(sourceId: string): Promise<PiiFlag[]> {
    const { data, error } = await this.supabase
      .from('pii_flags')
      .select(
        'id, source_id, category, content, start_offset, end_offset, detector, validation_status, ai_rationale',
      )
      .eq('source_id', sourceId)
      .neq('validation_status', 'rejected')
      .order('start_offset');
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return (data ?? []).map((r) => ({
      id: r.id as string,
      sourceId: r.source_id as string,
      category: r.category as PiiFlag['category'],
      content: r.content as string,
      startOffset: r.start_offset as number,
      endOffset: r.end_offset as number,
      detector: r.detector as PiiFlag['detector'],
      validationStatus: r.validation_status as PiiFlag['validationStatus'],
      rationale: (r.ai_rationale as string | null) ?? null,
    }));
  }

  /** What AI suggested for a source and a person hasn't reviewed yet. */
  async listSuggestions(sourceId: string): Promise<SourceSuggestions> {
    const [evidenceRes, flags, tagRes] = await Promise.all([
      this.supabase
        .from('evidence')
        .select(EVIDENCE_COLUMNS)
        .eq('source_id', sourceId)
        .eq('validation_status', 'suggested')
        .order('start_offset', { ascending: true, nullsFirst: false }),
      this.listPiiFlags(sourceId),
      this.supabase
        .from('tag_assignments')
        .select(
          'id, evidence_id, ai_rationale, tags(id, name, category, color, origin), evidence!inner(content, source_id, start_offset)',
        )
        .eq('validation_status', 'suggested')
        .eq('evidence.source_id', sourceId),
    ]);
    if (evidenceRes.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, evidenceRes.error);
    if (tagRes.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, tagRes.error);

    const { data: links, error: linkError } = await this.supabase
      .from('evidence_links')
      .select('observation_id, evidence!inner(source_id)')
      .eq('validation_status', 'suggested')
      .not('observation_id', 'is', null)
      .eq('evidence.source_id', sourceId);
    if (linkError) fail(ErrorCode.RESEARCH_LOAD_FAILED, linkError);
    const observationIds = [...new Set((links ?? []).map((l) => l.observation_id as string))];
    let observations: Observation[] = [];
    if (observationIds.length) {
      const { data, error } = await this.supabase
        .from('observations')
        .select(OBSERVATION_COLUMNS)
        .in('id', observationIds)
        .eq('validation_status', 'suggested')
        .order('created_at');
      if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
      observations = (data ?? []).map((r) => mapObservation(r as Row));
    }

    const tags: TagSuggestion[] = ((tagRes.data ?? []) as Row[])
      .map((r) => {
        const tag = r['tags'] as Row | null;
        const ev = r['evidence'] as Row | null;
        if (!tag || !ev) return null;
        return {
          id: r['id'] as string,
          evidenceId: r['evidence_id'] as string,
          evidenceContent: ev['content'] as string,
          tag: mapTag(tag),
          tagIsNew: tag['origin'] === 'ai',
          rationale: (r['ai_rationale'] as string | null) ?? '',
          order: (ev['start_offset'] as number | null) ?? 0,
        };
      })
      .filter((t): t is TagSuggestion & { order: number } => !!t)
      .sort((a, b) => a.order - b.order)
      .map((t) => {
        const { order, ...rest } = t;
        void order;
        return rest;
      });

    return {
      evidence: (evidenceRes.data ?? []).map((r) => mapEvidence(r as Row)),
      observations,
      tags,
      personalData: flags.filter((f) => f.validationStatus === 'suggested'),
    };
  }

  private reviewFields(userId: string, accept: boolean) {
    return {
      validation_status: accept ? 'accepted' : 'rejected',
      reviewed_by: userId,
      reviewed_at: new Date().toISOString(),
    };
  }

  /** Accepting AI evidence makes it research; dismissing keeps it hidden so it isn't suggested again. */
  async reviewEvidence(ids: string[], userId: string, accept: boolean): Promise<void> {
    if (!ids.length) return;
    const { error } = await this.supabase
      .from('evidence')
      .update(this.reviewFields(userId, accept))
      .in('id', ids)
      .eq('validation_status', 'suggested');
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /**
   * Accepts (optionally with your edits; the AI's wording stays in ai_original)
   * or dismisses an AI observation, with its evidence links.
   */
  async reviewObservation(
    id: string,
    userId: string,
    accept: boolean,
    edits?: ObservationInput,
  ): Promise<void> {
    const { error } = await this.supabase
      .from('observations')
      .update({
        ...this.reviewFields(userId, accept),
        ...(accept && edits ? { content: edits.content, kind: edits.kind } : {}),
      })
      .eq('id', id)
      .eq('validation_status', 'suggested');
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    const { error: linkError } = await this.supabase
      .from('evidence_links')
      .update(this.reviewFields(userId, accept))
      .eq('observation_id', id)
      .eq('validation_status', 'suggested');
    if (linkError) fail(ErrorCode.RESEARCH_SAVE_FAILED, linkError);
  }

  /** Accepts or dismisses a suggested tag; a new AI tag nothing uses any more is removed. */
  async reviewTag(suggestion: TagSuggestion, userId: string, accept: boolean): Promise<void> {
    const { error } = await this.supabase
      .from('tag_assignments')
      .update(this.reviewFields(userId, accept))
      .eq('id', suggestion.id)
      .eq('validation_status', 'suggested');
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    if (accept || !suggestion.tagIsNew) return;
    const { count } = await this.supabase
      .from('tag_assignments')
      .select('id', { count: 'exact', head: true })
      .eq('tag_id', suggestion.tag.id)
      .neq('validation_status', 'rejected');
    if (count === 0) {
      await this.supabase.from('tags').delete().eq('id', suggestion.tag.id).eq('origin', 'ai');
    }
  }

  /** Confirms a span as personal data (masked from AI from now on), or dismisses it. */
  async reviewPiiFlag(id: string, userId: string, accept: boolean): Promise<void> {
    const { error } = await this.supabase
      .from('pii_flags')
      .update(this.reviewFields(userId, accept))
      .eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /** Flags a span you selected as personal data yourself. */
  async flagPii(args: {
    projectId: string;
    sourceId: string;
    userId: string;
    content: string;
    startOffset: number;
    endOffset: number;
    category: PiiFlag['category'];
  }): Promise<void> {
    const now = new Date().toISOString();
    const { error } = await this.supabase.from('pii_flags').upsert(
      {
        project_id: args.projectId,
        source_id: args.sourceId,
        category: args.category,
        content: args.content,
        start_offset: args.startOffset,
        end_offset: args.endOffset,
        detector: 'person',
        origin: 'human',
        validation_status: 'accepted',
        reviewed_by: args.userId,
        reviewed_at: now,
        created_by: args.userId,
      },
      { onConflict: 'source_id,start_offset,end_offset' },
    );
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  // Themes (Phase 4b) ----------------------------------------------------------

  /** Accepted themes and AI suggestions still waiting for review, oldest first. */
  async listThemes(projectId: string): Promise<Theme[]> {
    const { data, error } = await this.supabase
      .from('themes')
      .select(THEME_COLUMNS)
      .eq('project_id', projectId)
      .in('validation_status', ['accepted', 'suggested'])
      .order('created_at');
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return (data ?? []).map((r) => mapTheme(r as Row));
  }

  async createTheme(args: {
    projectId: string;
    createdBy: string;
    name: string;
    observationIds?: string[];
  }): Promise<Theme> {
    const { data, error } = await this.supabase
      .from('themes')
      .insert({ project_id: args.projectId, name: args.name, created_by: args.createdBy })
      .select('id')
      .single();
    if (error || !data) fail(ErrorCode.RESEARCH_SAVE_FAILED, error ?? new Error('no theme'));
    const id = (data as Row)['id'] as string;
    for (const observationId of args.observationIds ?? []) {
      await this.addToTheme({ ...args, themeId: id, observationId });
    }
    const { data: row, error: loadError } = await this.supabase
      .from('themes')
      .select(THEME_COLUMNS)
      .eq('id', id)
      .single();
    if (loadError) fail(ErrorCode.RESEARCH_LOAD_FAILED, loadError);
    return mapTheme(row as Row);
  }

  async renameTheme(id: string, name: string): Promise<void> {
    const { error } = await this.supabase.from('themes').update({ name }).eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /** Deletes the theme; its observations stay, unsorted. */
  async deleteTheme(id: string): Promise<void> {
    const { error } = await this.supabase.from('themes').delete().eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /** Puts an observation in a theme (a person's choice, so accepted at once). */
  async addToTheme(args: {
    projectId: string;
    createdBy: string;
    themeId: string;
    observationId: string;
    position?: number;
  }): Promise<void> {
    const { error } = await this.supabase.from('theme_observations').upsert(
      {
        theme_id: args.themeId,
        observation_id: args.observationId,
        project_id: args.projectId,
        position: args.position ?? 0,
        origin: 'human',
        validation_status: 'accepted',
        ai_rationale: null,
        ai_run_id: null,
        reviewed_by: null,
        reviewed_at: null,
        created_by: args.createdBy,
      },
      { onConflict: 'theme_id,observation_id' },
    );
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async removeFromTheme(themeId: string, observationId: string): Promise<void> {
    const { error } = await this.supabase
      .from('theme_observations')
      .delete()
      .eq('theme_id', themeId)
      .eq('observation_id', observationId);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /** Moves an observation from one theme to another (or out of themes when `to` is null). */
  async moveObservation(args: {
    projectId: string;
    createdBy: string;
    observationId: string;
    from: string | null;
    to: string | null;
    position?: number;
  }): Promise<void> {
    if (args.from === args.to) return;
    if (args.to) await this.addToTheme({ ...args, themeId: args.to });
    if (args.from) await this.removeFromTheme(args.from, args.observationId);
  }

  /**
   * Accepts an AI theme (with an optional new name) and the grouping it
   * suggested, or dismisses it: the theme is kept as rejected so the same
   * suggestion isn't made again, and its observations go back to unsorted.
   */
  async reviewTheme(id: string, userId: string, accept: boolean, name?: string): Promise<void> {
    const { error } = await this.supabase
      .from('themes')
      .update({ ...this.reviewFields(userId, accept), ...(accept && name ? { name } : {}) })
      .eq('id', id)
      .eq('validation_status', 'suggested');
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    const { error: linkError } = await this.supabase
      .from('theme_observations')
      .update(this.reviewFields(userId, accept))
      .eq('theme_id', id)
      .eq('validation_status', 'suggested');
    if (linkError) fail(ErrorCode.RESEARCH_SAVE_FAILED, linkError);
  }

  /**
   * Accepts an observation AI suggested into an existing theme, or dismisses
   * it: the link is kept as rejected so the same move isn't suggested again,
   * and the observation goes back to unsorted.
   */
  async reviewThemeMember(
    themeId: string,
    observationId: string,
    userId: string,
    accept: boolean,
  ): Promise<void> {
    const { error } = await this.supabase
      .from('theme_observations')
      .update(this.reviewFields(userId, accept))
      .eq('theme_id', themeId)
      .eq('observation_id', observationId)
      .eq('validation_status', 'suggested');
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  // From a board: FigJam (Phase 7c) and Miro (7f) ---------------------------------------------------

  /** Stickies people added on a linked FigJam board, waiting for review, oldest first. */
  async listBoardSuggestions(projectId: string): Promise<BoardSuggestion[]> {
    const { data, error } = await this.supabase
      .from('observations')
      .select(`${OBSERVATION_COLUMNS}, theme_observations(theme_id, validation_status)`)
      .eq('project_id', projectId)
      .eq('origin', 'import')
      .in('validation_status', ['suggested', 'draft'])
      .order('created_at');
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return (data ?? []).map((r) => {
      const row = r as Row;
      return {
        observation: mapObservation(row),
        themeIds: ((row['theme_observations'] as Row[] | null) ?? [])
          .filter((l) => l['validation_status'] !== 'rejected')
          .map((l) => l['theme_id'] as string),
      };
    });
  }

  /**
   * Accepts or dismisses a sticky from FigJam. Accepting also accepts its
   * place in themes that are accepted (a FigJam theme still waiting is
   * accepted with its stickies); dismissing takes it out of every theme.
   */
  async reviewBoardObservation(
    id: string,
    userId: string,
    accept: boolean,
    acceptedThemeIds: string[],
  ): Promise<void> {
    const { error } = await this.supabase
      .from('observations')
      .update(this.reviewFields(userId, accept))
      .eq('id', id)
      .eq('origin', 'import')
      .in('validation_status', ['suggested', 'draft']);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    if (accept && acceptedThemeIds.length === 0) return;
    let links = this.supabase
      .from('theme_observations')
      .update(this.reviewFields(userId, accept))
      .eq('observation_id', id)
      .eq('validation_status', 'suggested');
    if (accept) links = links.in('theme_id', acceptedThemeIds);
    const { error: linkError } = await links;
    if (linkError) fail(ErrorCode.RESEARCH_SAVE_FAILED, linkError);
  }

  // Insights (Phase 4b) --------------------------------------------------------

  /** Accepted insights and AI drafts still waiting for review, drafts first. */
  async listInsights(projectId: string): Promise<Insight[]> {
    const { data, error } = await this.supabase
      .from('insights')
      .select(INSIGHT_COLUMNS)
      .eq('project_id', projectId)
      .in('validation_status', ['accepted', 'suggested'])
      .order('created_at', { ascending: false });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return (data ?? [])
      .map((r) => mapInsight(r as Row))
      .sort(
        (a, b) =>
          Number(b.validationStatus === 'suggested') - Number(a.validationStatus === 'suggested'),
      );
  }

  private insightFields(input: InsightInput) {
    return {
      statement: input.statement,
      confidence: input.confidence,
      confidence_basis: input.confidence ? input.confidenceBasis : null,
    };
  }

  /**
   * Accepts an AI draft (with optional edits) and the quotes it cites, or
   * dismisses it so it isn't drafted again. The quotes are reviewed first:
   * the database only accepts an insight with accepted supporting evidence.
   */
  async reviewInsight(
    id: string,
    userId: string,
    accept: boolean,
    edits?: InsightInput,
  ): Promise<void> {
    const { error: linkError } = await this.supabase
      .from('evidence_links')
      .update(this.reviewFields(userId, accept))
      .eq('insight_id', id)
      .eq('validation_status', 'suggested');
    if (linkError) fail(ErrorCode.RESEARCH_SAVE_FAILED, linkError);
    const { error } = await this.supabase
      .from('insights')
      .update({
        ...this.reviewFields(userId, accept),
        ...(accept && edits ? this.insightFields(edits) : {}),
      })
      .eq('id', id)
      .eq('validation_status', 'suggested');
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async updateInsight(id: string, input: InsightInput): Promise<void> {
    const { error } = await this.supabase
      .from('insights')
      .update(this.insightFields(input))
      .eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async deleteInsight(id: string): Promise<void> {
    const { error } = await this.supabase.from('insights').delete().eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /** A quote that doesn't really push back (or support): take it off the insight. */
  async dismissInsightQuote(linkId: string, userId: string): Promise<void> {
    const { error } = await this.supabase
      .from('evidence_links')
      .update(this.reviewFields(userId, false))
      .eq('id', linkId);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  // Opportunities and decisions (Phase 6a) --------------------------------------------

  async listOpportunities(projectId: string): Promise<Opportunity[]> {
    const { data, error } = await this.supabase
      .from('opportunities')
      .select(
        'id, project_id, kind, title, description, priority, origin, validation_status, ai_rationale, created_at, opportunity_insights(insight_id), decision_opportunities(decision_id)',
      )
      .eq('project_id', projectId)
      .in('validation_status', ['accepted', 'suggested'])
      .order('created_at', { ascending: false });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return ((data ?? []) as Row[])
      .map((r) => ({
        id: r.id as string,
        projectId: r.project_id as string,
        kind: r.kind as OpportunityKind,
        title: r.title as string,
        description: (r.description as string | null) ?? null,
        priority: (r.priority as OpportunityPriority | null) ?? null,
        origin: r.origin as Origin,
        validationStatus: r.validation_status as ValidationStatus,
        aiRationale: (r.ai_rationale as string | null) ?? null,
        createdAt: r.created_at as string,
        insightIds: ((r.opportunity_insights as Row[] | null) ?? []).map(
          (l) => l.insight_id as string,
        ),
        decisionIds: ((r.decision_opportunities as Row[] | null) ?? []).map(
          (l) => l.decision_id as string,
        ),
      }))
      .sort(
        (a, b) =>
          Number(b.validationStatus === 'suggested') - Number(a.validationStatus === 'suggested'),
      );
  }

  /** Replaces an item's links in a join table with the given set. */
  private async setLinks(
    table: 'opportunity_insights' | 'decision_insights' | 'decision_opportunities',
    owner: { column: string; id: string },
    target: string,
    ids: string[],
    projectId: string,
    userId: string,
  ): Promise<void> {
    const { data, error } = await this.supabase
      .from(table)
      .select(target)
      .eq(owner.column, owner.id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    const current = new Set(((data ?? []) as unknown as Row[]).map((r) => r[target] as string));
    const wanted = new Set(ids);
    const removed = [...current].filter((id) => !wanted.has(id));
    const added = [...wanted].filter((id) => !current.has(id));
    if (removed.length) {
      const { error: delError } = await this.supabase
        .from(table)
        .delete()
        .eq(owner.column, owner.id)
        .in(target, removed);
      if (delError) fail(ErrorCode.RESEARCH_SAVE_FAILED, delError);
    }
    if (added.length) {
      const { error: insError } = await this.supabase.from(table).insert(
        added.map((id) => ({
          [owner.column]: owner.id,
          [target]: id,
          project_id: projectId,
          created_by: userId,
        })),
      );
      if (insError) fail(ErrorCode.RESEARCH_SAVE_FAILED, insError);
    }
  }

  private opportunityFields(input: OpportunityInput) {
    return {
      kind: input.kind,
      title: input.title,
      description: input.description,
      priority: input.priority,
    };
  }

  async createOpportunity(
    projectId: string,
    userId: string,
    input: OpportunityInput,
  ): Promise<string> {
    const id = crypto.randomUUID();
    const { error } = await this.supabase.from('opportunities').insert({
      id,
      project_id: projectId,
      ...this.opportunityFields(input),
      created_by: userId,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    await this.setLinks(
      'opportunity_insights',
      { column: 'opportunity_id', id },
      'insight_id',
      input.insightIds,
      projectId,
      userId,
    );
    return id;
  }

  async updateOpportunity(
    id: string,
    projectId: string,
    userId: string,
    input: OpportunityInput,
  ): Promise<void> {
    const { error } = await this.supabase
      .from('opportunities')
      .update(this.opportunityFields(input))
      .eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    await this.setLinks(
      'opportunity_insights',
      { column: 'opportunity_id', id },
      'insight_id',
      input.insightIds,
      projectId,
      userId,
    );
  }

  async setOpportunityPriority(id: string, priority: OpportunityPriority | null): Promise<void> {
    const { error } = await this.supabase.from('opportunities').update({ priority }).eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /** Accepts an AI suggestion (with optional edits) or dismisses it so it isn't suggested again. */
  async reviewOpportunity(
    id: string,
    projectId: string,
    userId: string,
    accept: boolean,
    edits?: OpportunityInput,
  ): Promise<void> {
    if (accept && edits) {
      await this.setLinks(
        'opportunity_insights',
        { column: 'opportunity_id', id },
        'insight_id',
        edits.insightIds,
        projectId,
        userId,
      );
    }
    const { error } = await this.supabase
      .from('opportunities')
      .update({
        ...this.reviewFields(userId, accept),
        ...(accept && edits ? this.opportunityFields(edits) : {}),
      })
      .eq('id', id)
      .eq('validation_status', 'suggested');
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async deleteOpportunity(id: string): Promise<void> {
    const { error } = await this.supabase.from('opportunities').delete().eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async listDecisions(projectId: string): Promise<Decision[]> {
    const { data, error } = await this.supabase
      .from('decisions')
      .select(
        'id, project_id, title, rationale, status, decided_at, superseded_by, created_at, decision_insights(insight_id), decision_opportunities(opportunity_id)',
      )
      .eq('project_id', projectId)
      .order('created_at', { ascending: false });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return ((data ?? []) as Row[]).map((r) => ({
      id: r.id as string,
      projectId: r.project_id as string,
      title: r.title as string,
      rationale: (r.rationale as string | null) ?? null,
      status: r.status as DecisionStatus,
      decidedAt: (r.decided_at as string | null) ?? null,
      supersededBy: (r.superseded_by as string | null) ?? null,
      createdAt: r.created_at as string,
      insightIds: ((r.decision_insights as Row[] | null) ?? []).map((l) => l.insight_id as string),
      opportunityIds: ((r.decision_opportunities as Row[] | null) ?? []).map(
        (l) => l.opportunity_id as string,
      ),
    }));
  }

  /** Accepting or rejecting records who decided and when; back to proposed clears it. */
  private decisionStatusFields(status: DecisionInput['status'], userId: string) {
    return status === 'proposed'
      ? { status, decided_by: null, decided_at: null, superseded_by: null }
      : {
          status,
          decided_by: userId,
          decided_at: new Date().toISOString(),
          superseded_by: null,
        };
  }

  private async setDecisionLinks(
    id: string,
    projectId: string,
    userId: string,
    input: DecisionInput,
  ): Promise<void> {
    await this.setLinks(
      'decision_insights',
      { column: 'decision_id', id },
      'insight_id',
      input.insightIds,
      projectId,
      userId,
    );
    await this.setLinks(
      'decision_opportunities',
      { column: 'decision_id', id },
      'opportunity_id',
      input.opportunityIds,
      projectId,
      userId,
    );
  }

  async createDecision(projectId: string, userId: string, input: DecisionInput): Promise<string> {
    const id = crypto.randomUUID();
    const { error } = await this.supabase.from('decisions').insert({
      id,
      project_id: projectId,
      title: input.title,
      rationale: input.rationale,
      ...this.decisionStatusFields(input.status, userId),
      created_by: userId,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    await this.setDecisionLinks(id, projectId, userId, input);
    return id;
  }

  /** Saves edits; the decided time only changes when the status does. */
  async updateDecision(decision: Decision, userId: string, input: DecisionInput): Promise<void> {
    const { error } = await this.supabase
      .from('decisions')
      .update({
        title: input.title,
        rationale: input.rationale,
        ...(input.status !== decision.status
          ? this.decisionStatusFields(input.status, userId)
          : {}),
      })
      .eq('id', decision.id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    await this.setDecisionLinks(decision.id, decision.projectId, userId, input);
  }

  async setDecisionStatus(
    id: string,
    userId: string,
    status: DecisionInput['status'],
  ): Promise<void> {
    const { error } = await this.supabase
      .from('decisions')
      .update(this.decisionStatusFields(status, userId))
      .eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /** Marks a decision as replaced by a newer one; the newer one keeps its own status. */
  async supersedeDecision(id: string, byId: string): Promise<void> {
    const { error } = await this.supabase
      .from('decisions')
      .update({ status: 'superseded', superseded_by: byId })
      .eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async deleteDecision(id: string): Promise<void> {
    const { error } = await this.supabase.from('decisions').delete().eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /** Insights that opportunities or decisions rest on and that lost their evidence (0020). */
  async listInsightRisks(projectId: string): Promise<Map<string, InsightRisk>> {
    const { data, error } = await this.supabase.rpc('insight_support_risks', {
      p_project_id: projectId,
    });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return new Map(
      ((data ?? []) as Row[]).map((r) => [r.insight_id as string, r.reason as InsightRisk]),
    );
  }

  // Pattern cards (Phase 4) ------------------------------------------------------

  /** Open pattern cards, newest first. */
  /** Every active project in a workspace with its counts (Overview page). */
  async workspaceOverview(workspaceId: string): Promise<ProjectOverview[]> {
    const { data, error } = await this.supabase.rpc('workspace_overview', {
      p_workspace_id: workspaceId,
    });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    const n = (r: Row, k: string) => Number(r[k] ?? 0);
    return ((data ?? []) as Row[]).map((r) => ({
      projectId: r.project_id as string,
      projectName: r.project_name as string,
      updatedAt: r.updated_at as string,
      studies: n(r, 'studies'),
      sources: n(r, 'sources'),
      sourcesWithoutQuotes: n(r, 'sources_without_quotes'),
      quotes: n(r, 'quotes'),
      participants: n(r, 'participants'),
      observations: n(r, 'observations'),
      unsortedObservations: n(r, 'unsorted_observations'),
      themes: n(r, 'themes'),
      themesWithoutInsights: n(r, 'themes_without_insights'),
      insights: n(r, 'insights'),
      draftInsights: n(r, 'draft_insights'),
      openPatterns: n(r, 'open_patterns'),
      openGaps: n(r, 'open_gaps'),
      openContradictions: n(r, 'open_contradictions'),
    }));
  }

  /** The newest open cards across a workspace's active projects. */
  async listWorkspaceSignals(workspaceId: string, limit = 8): Promise<WorkspaceSignal[]> {
    const { data, error } = await this.supabase
      .from('research_signals')
      .select(
        'id, project_id, kind, topic, rationale, created_at, projects!inner(name, workspace_id, status)',
      )
      .eq('status', 'open')
      .eq('projects.workspace_id', workspaceId)
      .eq('projects.status', 'active')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return ((data ?? []) as Row[]).map((r) => ({
      id: r.id as string,
      projectId: r.project_id as string,
      projectName: ((r.projects as Row | null)?.name as string | undefined) ?? 'Project',
      kind: r.kind as WorkspaceSignal['kind'],
      topic: r.topic as string,
      rationale: r.rationale as string,
      createdAt: r.created_at as string,
    }));
  }

  /** Themes and insights elsewhere in the workspace that share words with this one. */
  /** Themes, insights and quotes across a workspace that contain the term (Phase 5d). */
  async search(workspaceId: string, term: string): Promise<KnowledgeSearchResults> {
    const { data, error } = await this.supabase.rpc('search_knowledge', {
      p_workspace_id: workspaceId,
      p_term: term,
    });
    if (error) fail(ErrorCode.SEARCH_FAILED, error);
    const results: KnowledgeSearchResults = { themes: [], insights: [], quotes: [] };
    for (const r of (data ?? []) as Row[]) {
      const id = r.id as string;
      const projectId = r.project_id as string;
      if (r.kind === 'theme') {
        results.themes.push({
          kind: 'theme',
          id,
          projectId,
          name: r.title as string,
          description: (r.snippet as string | null) ?? null,
          observationCount: Number(r.detail ?? 0),
        });
      } else if (r.kind === 'insight') {
        results.insights.push({
          kind: 'insight',
          id,
          projectId,
          statement: r.title as string,
          description: (r.snippet as string | null) ?? null,
          confidence: (r.detail as 'low' | 'medium' | 'high' | null) ?? null,
          status: r.status === 'accepted' ? 'accepted' : 'draft',
        });
      } else if (r.kind === 'quote') {
        results.quotes.push({
          kind: 'quote',
          id,
          projectId,
          sourceId: r.source_id as string,
          text: r.title as string,
          sourceTitle: r.snippet as string,
          speaker: (r.detail as string | null) ?? null,
        });
      }
    }
    return results;
  }

  async listRelated(kind: 'theme' | 'insight', id: string): Promise<RelatedItem[]> {
    const { data, error } = await this.supabase.rpc('related_knowledge', {
      p_kind: kind,
      p_id: id,
      p_limit: 10,
    });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return ((data ?? []) as Row[]).map((r) => ({
      kind: r.kind as RelatedItem['kind'],
      id: r.id as string,
      projectId: r.project_id as string,
      projectName: r.project_name as string,
      studyId: (r.study_id as string | null) ?? null,
      studyTitle: (r.study_title as string | null) ?? null,
      label: r.label as string,
      sharedWords: markedWords((r.matched as string | null) ?? ''),
      score: Number(r.score),
    }));
  }

  async listSignals(projectId: string): Promise<ResearchSignal[]> {
    const { data, error } = await this.supabase
      .from('research_signals')
      .select(SIGNAL_COLUMNS)
      .eq('project_id', projectId)
      .eq('status', 'open')
      .order('created_at', { ascending: false });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return (data ?? []).map((r) => mapSignal(r as Row));
  }

  /** Dismisses a card; its topic isn't suggested again. */
  async dismissSignal(id: string, userId: string): Promise<void> {
    const { error } = await this.supabase
      .from('research_signals')
      .update({ status: 'dismissed', reviewed_by: userId, reviewed_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status', 'open');
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /**
   * Makes a theme of a card: named after its topic, holding the accepted
   * observations that cite its supporting quotes. A person made this choice,
   * so the theme is accepted at once. The card is closed and points to it.
   */
  async themeFromSignal(signal: ResearchSignal, userId: string): Promise<Theme> {
    const evidenceIds = signal.supports.map((q) => q.evidenceId);
    let observationIds: string[] = [];
    if (evidenceIds.length) {
      const { data, error } = await this.supabase
        .from('evidence_links')
        .select('observation_id, observations(validation_status)')
        .eq('project_id', signal.projectId)
        .eq('validation_status', 'accepted')
        .in('evidence_id', evidenceIds)
        .not('observation_id', 'is', null);
      if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
      observationIds = [
        ...new Set(
          ((data ?? []) as Row[])
            .filter((l) => (l['observations'] as Row | null)?.['validation_status'] === 'accepted')
            .map((l) => l['observation_id'] as string),
        ),
      ];
    }
    const name = signal.topic.charAt(0).toUpperCase() + signal.topic.slice(1);
    const theme = await this.createTheme({
      projectId: signal.projectId,
      createdBy: userId,
      name,
      observationIds,
    });
    const { error } = await this.supabase
      .from('research_signals')
      .update({
        status: 'themed',
        theme_id: theme.id,
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', signal.id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    return theme;
  }
}
