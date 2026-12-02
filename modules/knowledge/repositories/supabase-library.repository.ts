import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import type {
  CreatedDates,
  LibraryBrowse,
  LibraryInsight,
  LibraryKind,
  LibraryOverview,
  LibraryQuote,
  LibrarySource,
  LibraryTheme,
} from '../types/knowledge.types';

type Row = Record<string, unknown>;

function fail(error: PostgrestError | Error | { message: string }): never {
  throw new AppError({
    code: ErrorCode.RESEARCH_LOAD_FAILED,
    message: error.message,
    cause: error,
  });
}

const one = (value: unknown): Row | null =>
  (Array.isArray(value) ? (value[0] as Row | undefined) : (value as Row | null)) ?? null;

/** Rows per "See all" list. */
export const BROWSE_LIMIT = 100;
/** Rows per card on the start screen. */
const CARD_LIMIT = 5;

/**
 * The Research page's library: what was collected across the workspace, before
 * anything is typed. Plain reads under row-level security, scoped to the
 * workspace's projects (trashed projects are hidden by RLS). Same visibility
 * rules as search_knowledge (0019): accepted themes, accepted and draft
 * insights, accepted quotes, and no quotes from participants who withdrew consent.
 */
export class SupabaseLibraryRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  private async projectIds(workspaceId: string): Promise<string[]> {
    const { data, error } = await this.supabase
      .from('projects')
      .select('id')
      .eq('workspace_id', workspaceId);
    if (error) fail(error);
    return (data ?? []).map((p) => p['id'] as string);
  }

  private async insights(projectIds: string[], limit: number): Promise<LibraryInsight[]> {
    const { data, error } = await this.supabase
      .from('insights')
      .select(
        'id, project_id, statement, description, confidence, validation_status, created_at, evidence_links(validation_status, stance)',
      )
      .in('project_id', projectIds)
      .in('validation_status', ['accepted', 'draft'])
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) fail(error);
    return ((data as Row[] | null) ?? []).map((r) => ({
      id: r['id'] as string,
      projectId: r['project_id'] as string,
      statement: r['statement'] as string,
      description: (r['description'] as string | null) ?? null,
      status: r['validation_status'] === 'accepted' ? 'accepted' : 'draft',
      confidence: (r['confidence'] as LibraryInsight['confidence']) ?? null,
      quoteCount: ((r['evidence_links'] as Row[] | null) ?? []).filter(
        (l) => l['validation_status'] !== 'rejected' && l['stance'] !== 'contradicts',
      ).length,
      createdAt: r['created_at'] as string,
    }));
  }

  private async count(table: string, projectIds: string[], statuses?: string[]) {
    let query = this.supabase
      .from(table)
      .select('id', { count: 'exact', head: true })
      .in('project_id', projectIds);
    if (statuses) query = query.in('validation_status', statuses);
    const { count, error } = await query;
    if (error) fail(error);
    return count ?? 0;
  }

  /** Accepted themes, the ones with the most accepted observations first. */
  private async themes(projectIds: string[]): Promise<LibraryTheme[]> {
    const { data, error } = await this.supabase
      .from('themes')
      .select(
        'id, project_id, name, description, created_at, theme_observations(validation_status)',
      )
      .in('project_id', projectIds)
      .eq('validation_status', 'accepted')
      .order('updated_at', { ascending: false })
      .limit(BROWSE_LIMIT * 2);
    if (error) fail(error);
    return ((data as Row[] | null) ?? [])
      .map((r) => ({
        id: r['id'] as string,
        projectId: r['project_id'] as string,
        name: r['name'] as string,
        description: (r['description'] as string | null) ?? null,
        observationCount: ((r['theme_observations'] as Row[] | null) ?? []).filter(
          (o) => (o['validation_status'] ?? 'accepted') === 'accepted',
        ).length,
        createdAt: r['created_at'] as string,
      }))
      .sort((a, b) => b.observationCount - a.observationCount);
  }

  private async sources(projectIds: string[], limit: number): Promise<LibrarySource[]> {
    const { data, error } = await this.supabase
      .from('research_sources')
      .select('id, project_id, title, source_type, created_at, participants(label)')
      .in('project_id', projectIds)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) fail(error);
    return ((data as Row[] | null) ?? []).map((r) => ({
      id: r['id'] as string,
      projectId: r['project_id'] as string,
      title: r['title'] as string,
      sourceType: r['source_type'] as string,
      participantLabel: (one(r['participants'])?.['label'] as string | undefined) ?? null,
      createdAt: r['created_at'] as string,
    }));
  }

  /** Accepted quotes, newest first, leaving out participants who withdrew consent. */
  private async quotes(projectIds: string[], limit: number): Promise<LibraryQuote[]> {
    const { data, error } = await this.supabase
      .from('evidence')
      .select(
        'id, project_id, source_id, content, speaker, created_at, participants(label, consent_status), research_sources(title, participants(label, consent_status))',
      )
      .in('project_id', projectIds)
      .eq('validation_status', 'accepted')
      .order('created_at', { ascending: false })
      // Extra rows so withdrawn participants can be dropped and still fill the list.
      .limit(limit * 2);
    if (error) fail(error);
    const out: LibraryQuote[] = [];
    for (const r of (data as Row[] | null) ?? []) {
      const source = one(r['research_sources']);
      const person = one(r['participants']) ?? one(source?.['participants']);
      if (person?.['consent_status'] === 'withdrawn') continue;
      out.push({
        id: r['id'] as string,
        projectId: r['project_id'] as string,
        sourceId: r['source_id'] as string,
        text: r['content'] as string,
        sourceTitle: (source?.['title'] as string | undefined) ?? 'Source',
        speaker:
          (person?.['label'] as string | undefined) ?? (r['speaker'] as string | null) ?? null,
        createdAt: r['created_at'] as string,
      });
      if (out.length >= limit) break;
    }
    return out;
  }

  /** Short search ideas: the most-used accepted tags. */
  private async tagSuggestions(projectIds: string[]): Promise<string[]> {
    const { data, error } = await this.supabase
      .from('tags')
      .select('name, tag_assignments(validation_status)')
      .in('project_id', projectIds)
      .limit(200);
    if (error) fail(error);
    const uses = new Map<string, number>();
    for (const r of (data as Row[] | null) ?? []) {
      const name = String(r['name']).trim().toLowerCase();
      if (name.length < 2 || name.length > 24) continue;
      const n = ((r['tag_assignments'] as Row[] | null) ?? []).filter(
        (a) => a['validation_status'] === 'accepted',
      ).length;
      if (n > 0) uses.set(name, (uses.get(name) ?? 0) + n);
    }
    return [...uses.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name]) => name);
  }

  async overview(workspaceId: string): Promise<LibraryOverview> {
    const ids = await this.projectIds(workspaceId);
    if (ids.length === 0)
      return {
        insights: [],
        insightCount: 0,
        themes: [],
        themeCount: 0,
        sources: [],
        sourceCount: 0,
        quotes: [],
        suggestions: [],
      };
    const [insights, insightCount, themes, sources, sourceCount, quotes, tags] = await Promise.all([
      this.insights(ids, CARD_LIMIT),
      this.count('insights', ids, ['accepted', 'draft']),
      this.themes(ids),
      this.sources(ids, CARD_LIMIT),
      this.count('research_sources', ids),
      this.quotes(ids, CARD_LIMIT),
      this.tagSuggestions(ids),
    ]);
    const suggestions = tags.length
      ? tags
      : themes
          .map((t) => t.name.trim())
          .filter((name) => name.length <= 24)
          .slice(0, 4);
    return {
      insights,
      insightCount,
      themes: themes.slice(0, CARD_LIMIT),
      themeCount: themes.length,
      sources,
      sourceCount,
      quotes,
      suggestions,
    };
  }

  async browse(workspaceId: string, kind: LibraryKind): Promise<LibraryBrowse> {
    const ids = await this.projectIds(workspaceId);
    if (ids.length === 0) return { kind, items: [] } as LibraryBrowse;
    switch (kind) {
      case 'insight':
        return { kind, items: await this.insights(ids, BROWSE_LIMIT) };
      case 'theme':
        return { kind, items: (await this.themes(ids)).slice(0, BROWSE_LIMIT) };
      case 'quote':
        return { kind, items: await this.quotes(ids, BROWSE_LIMIT) };
      case 'source':
        return { kind, items: await this.sources(ids, BROWSE_LIMIT) };
    }
  }

  /** When each search result was created, for the Date filter. */
  async createdDates(ids: Partial<Record<string, string[]>>): Promise<CreatedDates> {
    const tables: Record<string, string> = {
      insight: 'insights',
      theme: 'themes',
      quote: 'evidence',
      source: 'research_sources',
      study: 'studies',
      project: 'projects',
    };
    const reads = Object.entries(ids)
      .filter(([kind, list]) => tables[kind] && list && list.length > 0)
      .map(async ([kind, list]) => {
        const { data, error } = await this.supabase
          .from(tables[kind]!)
          .select('id, created_at')
          .in('id', list!);
        if (error) fail(error);
        return (data as Row[] | null) ?? [];
      });
    const out: CreatedDates = {};
    for (const rows of await Promise.all(reads))
      for (const r of rows) out[r['id'] as string] = r['created_at'] as string;
    return out;
  }
}
