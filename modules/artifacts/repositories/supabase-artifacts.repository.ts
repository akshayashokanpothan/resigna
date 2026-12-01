import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import { fromContent, toContent, type StoredCite } from '../domain/artifact.domain';
import type {
  Artifact,
  ArtifactDetail,
  ArtifactStatus,
  ArtifactType,
  ArtifactVersion,
  CiteKind,
  CiteRisk,
  ArtifactContent,
  ArtifactDoc,
  ArtifactShare,
  VersionOrigin,
} from '../types/artifacts.types';

type Row = Record<string, unknown>;

function fail(code: ErrorCode, error: PostgrestError | Error | { message: string }): never {
  throw new AppError({ code, message: error.message, cause: error });
}

const ARTIFACT_COLUMNS =
  'id, project_id, artifact_type, title, status, current_version_id, created_at, updated_at, projects(name)';

function mapArtifact(r: Row): Artifact {
  return {
    id: r.id as string,
    projectId: r.project_id as string,
    projectName: ((r.projects as Row | null)?.name as string | undefined) ?? null,
    type: r.artifact_type as ArtifactType,
    title: r.title as string,
    status: r.status as ArtifactStatus,
    currentVersionId: (r.current_version_id as string | null) ?? null,
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
  };
}

const CITATION_COLUMNS =
  'id, claim_path, insight_id, theme_id, observation_id, evidence_id, opportunity_id, insights(statement), themes(name), observations(content), evidence(content, source_id, participant_id, participants(label), research_sources(participants(label))), opportunities(title)';

function mapCite(r: Row, risks: Map<string, CiteRisk>): StoredCite {
  const base = { claimPath: r.claim_path as string, risk: risks.get(r.id as string) };
  const pick = (
    kind: CiteKind,
    column: string,
    embed: string,
    field: string,
  ): StoredCite | null => {
    const id = r[column] as string | null;
    if (!id) return null;
    return {
      ...base,
      kind,
      id,
      label: ((r[embed] as Row | null)?.[field] as string | undefined) ?? '',
    };
  };
  const evidence = r.evidence as Row | null;
  if (r.evidence_id) {
    const own = (evidence?.participants as Row | null)?.label as string | undefined;
    const viaSource = ((evidence?.research_sources as Row | null)?.participants as Row | null)
      ?.label as string | undefined;
    return {
      ...base,
      kind: 'evidence',
      id: r.evidence_id as string,
      // A quote whose participant withdrew consent is hidden, as everywhere in the app.
      label: base.risk === 'consent_withdrawn' ? '' : ((evidence?.content as string) ?? ''),
      sourceId: (evidence?.source_id as string | null) ?? null,
      participant: own ?? viaSource ?? null,
    };
  }
  return (
    pick('insight', 'insight_id', 'insights', 'statement') ??
    pick('theme', 'theme_id', 'themes', 'name') ??
    pick('observation', 'observation_id', 'observations', 'content') ??
    pick('opportunity', 'opportunity_id', 'opportunities', 'title') ?? {
      ...base,
      kind: 'insight',
      id: null,
      label: '',
      risk: 'deleted',
    }
  );
}

export class SupabaseArtifactsRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async listForProject(projectId: string): Promise<Artifact[]> {
    const { data, error } = await this.supabase
      .from('artifacts')
      .select(ARTIFACT_COLUMNS)
      .eq('project_id', projectId)
      .neq('status', 'archived')
      .order('updated_at', { ascending: false });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return ((data ?? []) as Row[]).map(mapArtifact);
  }

  async listForWorkspace(workspaceId: string): Promise<Artifact[]> {
    const { data, error } = await this.supabase
      .from('artifacts')
      .select(
        'id, project_id, artifact_type, title, status, current_version_id, created_at, updated_at, projects!inner(name, workspace_id)',
      )
      .eq('projects.workspace_id', workspaceId)
      .neq('status', 'archived')
      .order('updated_at', { ascending: false })
      .limit(200);
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return ((data ?? []) as Row[]).map(mapArtifact);
  }

  async get(artifactId: string): Promise<ArtifactDetail | null> {
    const [artifact, versions] = await Promise.all([
      this.supabase.from('artifacts').select(ARTIFACT_COLUMNS).eq('id', artifactId).maybeSingle(),
      this.supabase
        .from('artifact_versions')
        .select('id, version, origin, created_at, created_by, restored:content->restoredFrom')
        .eq('artifact_id', artifactId)
        .order('version', { ascending: false }),
    ]);
    if (artifact.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, artifact.error);
    if (versions.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, versions.error);
    if (!artifact.data) return null;
    return {
      ...mapArtifact(artifact.data as Row),
      versions: ((versions.data ?? []) as Row[]).map((v) => ({
        id: v.id as string,
        version: v.version as number,
        origin: v.origin as VersionOrigin,
        createdAt: v.created_at as string,
        createdBy: (v.created_by as string | null) ?? null,
        restoredFrom: typeof v.restored === 'number' ? v.restored : null,
      })),
    };
  }

  /** One version, with its citations labelled and checked (artifact_claim_risks). */
  async getVersion(versionId: string): Promise<ArtifactVersion | null> {
    const [version, citations, risks] = await Promise.all([
      this.supabase
        .from('artifact_versions')
        .select(
          'id, artifact_id, version, origin, created_at, content, artifacts!artifact_versions_artifact_id_project_id_fkey(artifact_type)',
        )
        .eq('id', versionId)
        .maybeSingle(),
      this.supabase.from('artifact_citations').select(CITATION_COLUMNS).eq('version_id', versionId),
      this.supabase.rpc('artifact_claim_risks', { p_version_id: versionId }),
    ]);
    if (version.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, version.error);
    if (citations.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, citations.error);
    if (risks.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, risks.error);
    if (!version.data) return null;
    const riskById = new Map(
      ((risks.data ?? []) as Row[]).map((r) => [r.citation_id as string, r.reason as CiteRisk]),
    );
    const v = version.data as Row;
    return {
      id: v.id as string,
      artifactId: v.artifact_id as string,
      version: v.version as number,
      origin: v.origin as VersionOrigin,
      createdAt: v.created_at as string,
      doc: fromContent(
        ((v.artifacts as Row | null)?.artifact_type as string | undefined) ?? 'persona',
        (v.content as Partial<ArtifactContent>) ?? {},
        ((citations.data ?? []) as Row[]).map((c) => mapCite(c, riskById)),
      ),
    };
  }

  /** A new artifact and its first version; the artifact is removed again if the version fails. */
  async create(
    projectId: string,
    userId: string,
    doc: ArtifactDoc,
    origin: VersionOrigin,
    aiRunId?: string,
  ): Promise<string> {
    const id = crypto.randomUUID();
    const { content } = toContent(doc);
    const { error } = await this.supabase.from('artifacts').insert({
      id,
      project_id: projectId,
      artifact_type: doc.type,
      title: content.name.slice(0, 200),
      created_by: userId,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    try {
      await this.saveVersion(id, doc, origin, { aiRunId });
    } catch (e) {
      await this.supabase.from('artifacts').delete().eq('id', id);
      throw e;
    }
    return id;
  }

  /** Saves the artifact as the next version (a restore is a save of an old version's content). */
  async saveVersion(
    artifactId: string,
    doc: ArtifactDoc,
    origin: VersionOrigin,
    opts: { aiRunId?: string; restoredFrom?: number } = {},
  ): Promise<string> {
    const { content, citations } = toContent(doc, opts.restoredFrom);
    const { data, error } = await this.supabase.rpc('save_artifact_version', {
      p_artifact_id: artifactId,
      p_content: content,
      p_citations: citations,
      p_origin: origin,
      p_ai_run_id: opts.aiRunId ?? null,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    const { error: titleError } = await this.supabase
      .from('artifacts')
      .update({ title: content.name.slice(0, 200) })
      .eq('id', artifactId);
    if (titleError) fail(ErrorCode.RESEARCH_SAVE_FAILED, titleError);
    return data as string;
  }

  async remove(artifactId: string): Promise<void> {
    const { error } = await this.supabase.from('artifacts').delete().eq('id', artifactId);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  // Share links (6d) --------------------------------------------------------------------

  /** The artifact's links, newest first, revoked ones included so the page can say so. */
  async listShares(artifactId: string): Promise<ArtifactShare[]> {
    const { data, error } = await this.supabase
      .from('artifact_shares')
      .select('id, token, expires_at, revoked_at, created_at')
      .eq('artifact_id', artifactId)
      .order('created_at', { ascending: false });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return ((data ?? []) as Row[]).map((r) => ({
      id: r.id as string,
      token: r.token as string,
      expiresAt: (r.expires_at as string | null) ?? null,
      revokedAt: (r.revoked_at as string | null) ?? null,
      createdAt: r.created_at as string,
    }));
  }

  /** A new read-only link; the database makes the token. */
  async createShare(
    projectId: string,
    artifactId: string,
    userId: string,
    expiresAt: string | null,
  ): Promise<void> {
    const { error } = await this.supabase.from('artifact_shares').insert({
      project_id: projectId,
      artifact_id: artifactId,
      created_by: userId,
      expires_at: expiresAt,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /** Turns a link off for good. */
  async revokeShare(shareId: string): Promise<void> {
    const { error } = await this.supabase
      .from('artifact_shares')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', shareId)
      .is('revoked_at', null);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }
}
