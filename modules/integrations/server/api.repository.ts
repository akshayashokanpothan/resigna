import 'server-only';
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { ApiFailure } from './http.server';

/**
 * Reads and writes for /api/v1. The client acts as the caller (a short-lived
 * JWT), so RLS scopes every query exactly as in the app. Responses use stable,
 * camelCase field names: this is a public contract (v1), so add fields, never
 * rename or remove them.
 */

type Row = Record<string, unknown>;

export interface Page {
  limit: number;
  offset: number;
}

function check(error: PostgrestError | null): void {
  if (!error) return;
  // Raised by the API functions when a row isn't there (or RLS hides it).
  if (error.code === 'P0002') throw new ApiFailure('not_found', error.message);
  // Check constraints and bad input: the caller can fix these.
  if (error.code === '23514' || error.code === '22P02' || error.code === '23503') {
    throw new ApiFailure('invalid_request', error.message);
  }
  if (error.code === '42501') throw new ApiFailure('forbidden', 'Not allowed.');
  throw new Error(error.message);
}

const str = (v: unknown) => (v as string | null | undefined) ?? null;
const rows = (v: unknown) => ((v as Row[] | null) ?? []).filter(Boolean);

export class ApiRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async workspaces() {
    const { data, error } = await this.supabase
      .from('workspaces')
      .select('id, name, slug')
      .order('created_at');
    check(error);
    return rows(data).map((w) => ({
      id: w.id as string,
      name: w.name as string,
      slug: str(w.slug),
    }));
  }

  async listProjects(page: Page) {
    const { data, error } = await this.supabase
      .from('projects')
      .select('id, workspace_id, name, description, status, created_at, updated_at')
      .order('updated_at', { ascending: false })
      .range(page.offset, page.offset + page.limit - 1);
    check(error);
    return rows(data).map(mapProject);
  }

  /** The project, or a not_found failure when it doesn't exist or isn't the caller's. */
  async requireProject(projectId: string) {
    const { data, error } = await this.supabase
      .from('projects')
      .select('id, workspace_id, name, description, status, created_at, updated_at')
      .eq('id', projectId)
      .maybeSingle();
    check(error);
    if (!data) throw new ApiFailure('not_found', 'Project not found.');
    return mapProject(data as Row);
  }

  async listStudies(projectId: string) {
    const { data, error } = await this.supabase
      .from('studies')
      .select('id, title, goal, status, methods, starts_on, ends_on, created_at, updated_at')
      .eq('project_id', projectId)
      .order('created_at');
    check(error);
    return rows(data).map((s) => ({
      id: s.id as string,
      title: s.title as string,
      goal: str(s.goal),
      status: s.status as string,
      methods: (s.methods as string[]) ?? [],
      startsOn: str(s.starts_on),
      endsOn: str(s.ends_on),
      createdAt: s.created_at as string,
      updatedAt: s.updated_at as string,
    }));
  }

  async listThemes(projectId: string, studyId: string | null) {
    let query = this.supabase
      .from('themes')
      .select(
        'id, study_id, name, description, origin, validation_status, created_at, updated_at, theme_observations(observation_id, position, validation_status)',
      )
      .eq('project_id', projectId)
      .neq('validation_status', 'rejected')
      .order('created_at');
    if (studyId) query = query.eq('study_id', studyId);
    const { data, error } = await query;
    check(error);
    return rows(data).map((t) => ({
      id: t.id as string,
      studyId: str(t.study_id),
      name: t.name as string,
      description: str(t.description),
      origin: t.origin as string,
      status: t.validation_status as string,
      observations: rows(t.theme_observations)
        .filter((l) => l.validation_status !== 'rejected')
        .sort((a, b) => (a.position as number) - (b.position as number))
        .map((l) => ({
          observationId: l.observation_id as string,
          status: l.validation_status as string,
        })),
      createdAt: t.created_at as string,
      updatedAt: t.updated_at as string,
    }));
  }

  async listObservations(
    projectId: string,
    filter: { studyId: string | null; themeId: string | null },
    page: Page,
  ) {
    const themeJoin = filter.themeId ? 'theme_observations!inner' : 'theme_observations';
    let query = this.supabase
      .from('observations')
      .select(
        `id, study_id, kind, content, origin, validation_status, created_at, updated_at, ${themeJoin}(theme_id, validation_status), evidence_links(evidence_id, stance, validation_status)`,
      )
      .eq('project_id', projectId)
      .neq('validation_status', 'rejected')
      .order('created_at')
      .order('id')
      .range(page.offset, page.offset + page.limit - 1);
    if (filter.studyId) query = query.eq('study_id', filter.studyId);
    if (filter.themeId) query = query.eq('theme_observations.theme_id', filter.themeId);
    const { data, error } = await query;
    check(error);
    return rows(data).map((o) => ({
      id: o.id as string,
      studyId: str(o.study_id),
      kind: str(o.kind),
      content: o.content as string,
      origin: o.origin as string,
      status: o.validation_status as string,
      themeIds: rows(o.theme_observations)
        .filter((l) => l.validation_status !== 'rejected')
        .map((l) => l.theme_id as string),
      quotes: rows(o.evidence_links)
        .filter((l) => l.validation_status !== 'rejected')
        .map((l) => ({ quoteId: l.evidence_id as string, stance: l.stance as string })),
      createdAt: o.created_at as string,
      updatedAt: o.updated_at as string,
    }));
  }

  /** Consent-safe quotes (api_quotes in migration 0023). */
  async listQuotes(projectId: string, studyId: string | null, page: Page) {
    const { data, error } = await this.supabase.rpc('api_quotes', {
      p_project_id: projectId,
      p_study_id: studyId,
      p_limit: page.limit,
      p_offset: page.offset,
    });
    check(error);
    return rows(data).map((q) => ({
      id: q.id as string,
      content: q.content as string,
      type: q.evidence_type as string,
      participant: str(q.participant),
      sourceId: q.source_id as string,
      sourceTitle: q.source_title as string,
      studyId: q.study_id as string,
      startMs: (q.start_ms as number | null) ?? null,
      status: q.validation_status as string,
      createdAt: q.created_at as string,
    }));
  }

  async listInsights(projectId: string, studyId: string | null) {
    let query = this.supabase
      .from('insights')
      .select(
        'id, study_id, statement, description, confidence, confidence_basis, origin, validation_status, created_at, updated_at, insight_themes(theme_id)',
      )
      .eq('project_id', projectId)
      .neq('validation_status', 'rejected')
      .order('created_at');
    if (studyId) query = query.eq('study_id', studyId);
    const { data, error } = await query;
    check(error);
    return rows(data).map((i) => ({
      id: i.id as string,
      studyId: str(i.study_id),
      statement: i.statement as string,
      description: str(i.description),
      confidence: str(i.confidence),
      confidenceBasis: str(i.confidence_basis),
      origin: i.origin as string,
      status: i.validation_status as string,
      themeIds: rows(i.insight_themes).map((l) => l.theme_id as string),
      createdAt: i.created_at as string,
      updatedAt: i.updated_at as string,
    }));
  }

  async listArtifacts(projectId: string) {
    const { data, error } = await this.supabase
      .from('artifacts')
      .select('id, study_id, artifact_type, title, status, created_at, updated_at')
      .eq('project_id', projectId)
      .neq('status', 'archived')
      .order('updated_at', { ascending: false });
    check(error);
    return rows(data).map(mapArtifact);
  }

  /** An artifact with its current version and what each claim cites (ids only). */
  async getArtifact(projectId: string, artifactId: string) {
    const { data, error } = await this.supabase
      .from('artifacts')
      .select(
        'id, study_id, artifact_type, title, status, current_version_id, created_at, updated_at',
      )
      .eq('project_id', projectId)
      .eq('id', artifactId)
      .maybeSingle();
    check(error);
    if (!data) throw new ApiFailure('not_found', 'Artifact not found.');
    const artifact = data as Row;
    let version: Row | null = null;
    let citations: Row[] = [];
    if (artifact.current_version_id) {
      const [v, c] = await Promise.all([
        this.supabase
          .from('artifact_versions')
          .select('version, content, created_at')
          .eq('id', artifact.current_version_id as string)
          .maybeSingle(),
        this.supabase
          .from('artifact_citations')
          .select('claim_path, insight_id, theme_id, observation_id, evidence_id, opportunity_id')
          .eq('version_id', artifact.current_version_id as string)
          .order('claim_path'),
      ]);
      check(v.error);
      check(c.error);
      version = (v.data as Row | null) ?? null;
      citations = rows(c.data);
    }
    const content = version ? { ...(version.content as Row) } : null;
    if (content) delete content.restoredFrom;
    const quoteIds = [
      ...new Set(citations.map((c) => str(c.evidence_id)).filter((id): id is string => !!id)),
    ];
    const quotes = await this.quotesByIds(projectId, quoteIds);
    return {
      ...mapArtifact(artifact),
      version: version ? (version.version as number) : null,
      versionCreatedAt: version ? (version.created_at as string) : null,
      content,
      citations: citations.map((c) => ({
        claimPath: c.claim_path as string,
        insightId: str(c.insight_id),
        themeId: str(c.theme_id),
        observationId: str(c.observation_id),
        quoteId: str(c.evidence_id),
        opportunityId: str(c.opportunity_id),
      })),
      quotes,
    };
  }

  /**
   * The cited quotes' words, by the same rules as api_quotes (0023): none that
   * were rejected, come from a sensitive source, or are from someone who
   * withdrew consent. A quote left out here stays a citation without words.
   */
  private async quotesByIds(projectId: string, ids: string[]) {
    if (ids.length === 0) return [];
    const { data, error } = await this.supabase
      .from('evidence')
      .select('id, content, source_id, participant_id, validation_status')
      .eq('project_id', projectId)
      .in('id', ids.slice(0, 500));
    check(error);
    const evidence = rows(data).filter((e) => e.validation_status !== 'rejected');
    if (evidence.length === 0) return [];
    const sourceIds = [...new Set(evidence.map((e) => e.source_id as string))];
    const sources = await this.supabase
      .from('research_sources')
      .select('id, is_sensitive, participant_id')
      .eq('project_id', projectId)
      .in('id', sourceIds);
    check(sources.error);
    const sourceById = new Map(rows(sources.data).map((s) => [s.id as string, s]));
    const participantIds = new Set<string>();
    for (const e of evidence) {
      const source = sourceById.get(e.source_id as string);
      const pid = str(e.participant_id) ?? str(source?.participant_id);
      if (pid) participantIds.add(pid);
    }
    const people = participantIds.size
      ? await this.supabase
          .from('participants')
          .select('id, label, consent_status')
          .eq('project_id', projectId)
          .in('id', [...participantIds])
      : { data: [], error: null };
    check(people.error);
    const personById = new Map(rows(people.data).map((p) => [p.id as string, p]));
    const out: { id: string; content: string; participant: string | null; sourceId: string }[] = [];
    for (const e of evidence) {
      const source = sourceById.get(e.source_id as string);
      if (!source || source.is_sensitive) continue;
      const pid = str(e.participant_id) ?? str(source.participant_id);
      const person = pid ? personById.get(pid) : undefined;
      if (person?.consent_status === 'withdrawn') continue;
      out.push({
        id: e.id as string,
        content: e.content as string,
        participant: str(person?.label),
        sourceId: e.source_id as string,
      });
    }
    return out;
  }

  /** Changes after `since` in sequence order (the change feed, 0023). */
  async changes(projectId: string, since: number, limit: number) {
    const { data, error } = await this.supabase
      .from('change_feed')
      .select('seq, entity, entity_id, related_id, op, changed_at')
      .eq('project_id', projectId)
      .gt('seq', since)
      .order('seq')
      .limit(limit + 1);
    check(error);
    const all = rows(data);
    const page = all.slice(0, limit);
    const last = page.at(-1);
    return {
      changes: page.map((c) => ({
        seq: Number(c.seq),
        entity: c.entity as string,
        id: c.entity_id as string,
        relatedId: str(c.related_id),
        op: c.op as string,
        changedAt: c.changed_at as string,
      })),
      cursor: last ? Number(last.seq) : since,
      hasMore: all.length > limit,
    };
  }

  /** The latest sequence number for a project, so a client can start from "now". */
  async latestChange(projectId: string): Promise<number> {
    const { data, error } = await this.supabase
      .from('change_feed')
      .select('seq')
      .eq('project_id', projectId)
      .order('seq', { ascending: false })
      .limit(1)
      .maybeSingle();
    check(error);
    return data ? Number((data as Row).seq) : 0;
  }

  async renameTheme(projectId: string, themeId: string, name: string) {
    const { data, error } = await this.supabase
      .from('themes')
      .update({ name })
      .eq('project_id', projectId)
      .eq('id', themeId)
      .neq('validation_status', 'rejected')
      .select('id, name, updated_at')
      .maybeSingle();
    check(error);
    if (!data) throw new ApiFailure('not_found', 'Theme not found.');
    const t = data as Row;
    return { id: t.id as string, name: t.name as string, updatedAt: t.updated_at as string };
  }

  /** A new theme from an outside tool starts as a draft to review in Resigna. */
  async createDraftTheme(projectId: string, userId: string, name: string, studyId: string | null) {
    const { data, error } = await this.supabase
      .from('themes')
      .insert({
        project_id: projectId,
        study_id: studyId,
        name,
        origin: 'import',
        validation_status: 'draft',
        created_by: userId,
      })
      .select('id')
      .single();
    check(error);
    return { id: (data as Row).id as string, status: 'draft' };
  }

  async createDraftObservation(
    projectId: string,
    input: { content: string; studyId: string | null; themeId: string | null },
  ) {
    const { data, error } = await this.supabase.rpc('api_create_draft_observation', {
      p_project_id: projectId,
      p_content: input.content,
      p_study_id: input.studyId,
      p_theme_id: input.themeId,
    });
    check(error);
    return { id: data as string, status: 'draft' };
  }

  async moveObservation(
    projectId: string,
    observationId: string,
    input: { toThemeId: string; fromThemeId: string | null; keepExisting: boolean },
  ) {
    const { data, error } = await this.supabase.rpc('api_move_observation', {
      p_project_id: projectId,
      p_observation_id: observationId,
      p_to_theme_id: input.toThemeId,
      p_from_theme_id: input.fromThemeId,
      p_keep_existing: input.keepExisting,
    });
    check(error);
    return { changed: data === true };
  }

  /**
   * Everything a board shows (7b): accepted themes, accepted observations with
   * the themes they sit in and the quotes they link to, and those quotes
   * (consent-safe), plus the change-feed cursor to refresh from. Themes and
   * observations made on a board (7c) stay on it as suggestions until someone
   * accepts or dismisses them in Resigna.
   */
  async board(projectId: string, studyId: string | null) {
    const cursor = await this.latestChange(projectId);
    const themes = (await this.listThemes(projectId, studyId)).filter(onBoard);
    const observations: Awaited<ReturnType<ApiRepository['listObservations']>> = [];
    for (let offset = 0; offset < 5000; offset += 500) {
      const page = await this.listObservations(
        projectId,
        { studyId, themeId: null },
        { limit: 500, offset },
      );
      observations.push(...page);
      if (page.length < 500) break;
    }
    const quotes: Awaited<ReturnType<ApiRepository['listQuotes']>> = [];
    for (let offset = 0; offset < 10000; offset += 500) {
      const page = await this.listQuotes(projectId, studyId, { limit: 500, offset });
      quotes.push(...page);
      if (page.length < 500) break;
    }
    const themeIds = new Set(themes.map((t) => t.id));
    const accepted = observations.filter(onBoard);
    const quoteById = new Map(quotes.map((q) => [q.id, q]));
    const boardObservations = accepted.map((o) => ({
      id: o.id,
      status: boardStatus(o.status),
      content: o.content,
      kind: o.kind,
      themeIds: o.themeIds.filter((id) => themeIds.has(id)),
      // Only quotes that may leave Resigna; the rest are left out entirely.
      quoteIds: o.quotes.map((q) => q.quoteId).filter((id) => quoteById.has(id)),
    }));
    const linked = new Set(boardObservations.flatMap((o) => o.quoteIds));
    return {
      cursor,
      themes: themes.map((t) => ({
        id: t.id,
        status: boardStatus(t.status),
        name: t.name,
        description: t.description,
      })),
      observations: boardObservations,
      quotes: quotes
        .filter((q) => linked.has(q.id))
        .map((q) => ({
          id: q.id,
          content: q.content,
          participant: q.participant,
          sourceId: q.sourceId,
          sourceTitle: q.sourceTitle,
        })),
    };
  }

  /** Finds or makes the canvas for a FigJam (or Figma) file. */
  async linkCanvas(
    projectId: string,
    input: { tool: 'figjam' | 'figma'; fileKey: string; name: string; studyId: string | null },
  ) {
    const { data, error } = await this.supabase.rpc('api_link_canvas', {
      p_project_id: projectId,
      p_study_id: input.studyId,
      p_tool: input.tool,
      p_file_key: input.fileKey,
      p_name: input.name,
    });
    check(error);
    return { id: data as string };
  }

  private async requireCanvas(projectId: string, canvasId: string) {
    const { data: canvas, error } = await this.supabase
      .from('canvases')
      .select('id')
      .eq('project_id', projectId)
      .eq('id', canvasId)
      .maybeSingle();
    check(error);
    if (!canvas) throw new ApiFailure('not_found', 'Board not found.');
  }

  /** Saves which sticky is which, as the board has it now (0024). */
  async syncCanvasNodes(projectId: string, canvasId: string, nodes: unknown[]) {
    await this.requireCanvas(projectId, canvasId);
    const { data, error } = await this.supabase.rpc('api_sync_canvas_nodes', {
      p_canvas_id: canvasId,
      p_nodes: nodes,
    });
    check(error);
    return { cards: data as number };
  }

  /**
   * What people did on the board, applied to Resigna (0025): renames, moves,
   * new sections and stickies (as suggestions) and edits to those. Each op is
   * applied or skipped on its own.
   */
  async applyCanvasOps(projectId: string, canvasId: string, ops: unknown[]) {
    await this.requireCanvas(projectId, canvasId);
    const { data, error } = await this.supabase.rpc('api_canvas_apply', {
      p_canvas_id: canvasId,
      p_ops: ops,
    });
    check(error);
    return rows(data).map((r) => ({
      nodeId: str(r.nodeId),
      op: str(r.op),
      applied: r.applied === true,
      id: str(r.id),
    }));
  }

  async revokeToken(tokenId: string) {
    const { error } = await this.supabase.rpc('api_revoke_token', { p_id: tokenId });
    check(error);
  }
}

/**
 * Accepted items, and ones made on a board that still wait for review
 * (suggested, from import). Drafts from other outside tools are left out.
 */
function onBoard(item: { origin: string; status: string }): boolean {
  return item.status === 'accepted' || (item.origin === 'import' && item.status === 'suggested');
}

function boardStatus(status: string): 'accepted' | 'suggested' {
  return status === 'accepted' ? 'accepted' : 'suggested';
}

function mapProject(p: Row) {
  return {
    id: p.id as string,
    workspaceId: p.workspace_id as string,
    name: p.name as string,
    description: str(p.description),
    status: p.status as string,
    createdAt: p.created_at as string,
    updatedAt: p.updated_at as string,
  };
}

function mapArtifact(a: Row) {
  return {
    id: a.id as string,
    studyId: str(a.study_id),
    type: a.artifact_type as string,
    title: a.title as string,
    status: a.status as string,
    createdAt: a.created_at as string,
    updatedAt: a.updated_at as string,
  };
}
