import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import { draftDiffers } from '../domain/findings.domain';
import type {
  FindingsBlock,
  FindingsPage,
  FindingsReactions,
  FindingsShare,
  FindingsStats,
  IntroAi,
  ReactionKind,
  RenderedPage,
} from '../types/findings.types';

type Row = Record<string, unknown>;

function fail(code: ErrorCode, error: PostgrestError | Error | { message: string }): never {
  throw new AppError({ code, message: error.message, cause: error });
}

const PAGE_COLUMNS =
  'id, project_id, title, intro, intro_ai, status, draft_blocks, published, published_at, updated_at';

function mapPage(r: Row): FindingsPage {
  const blocks = (r.draft_blocks as FindingsBlock[] | null) ?? [];
  const published =
    (r.published as { title?: string; intro?: string | null; blocks?: FindingsBlock[] } | null) ??
    null;
  const title = r.title as string;
  const intro = (r.intro as string | null) ?? null;
  return {
    id: r.id as string,
    projectId: r.project_id as string,
    title,
    intro,
    introAi: (r.intro_ai as IntroAi | null) ?? null,
    status: r.status as FindingsPage['status'],
    blocks,
    publishedAt: (r.published_at as string | null) ?? null,
    updatedAt: r.updated_at as string,
    hasUnpublishedChanges: draftDiffers({ title, intro, blocks }, published),
  };
}

/** Findings pages through Supabase (row-level security scopes everything to the workspace). */
export class SupabaseFindingsRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async list(projectId: string): Promise<FindingsPage[]> {
    const { data, error } = await this.supabase
      .from('findings_pages')
      .select(PAGE_COLUMNS)
      .eq('project_id', projectId)
      .order('updated_at', { ascending: false });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return ((data ?? []) as Row[]).map(mapPage);
  }

  async get(pageId: string): Promise<FindingsPage | null> {
    const { data, error } = await this.supabase
      .from('findings_pages')
      .select(PAGE_COLUMNS)
      .eq('id', pageId)
      .maybeSingle();
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return data ? mapPage(data as Row) : null;
  }

  async create(projectId: string, userId: string, title: string): Promise<string> {
    const { data, error } = await this.supabase
      .from('findings_pages')
      .insert({ project_id: projectId, title, created_by: userId })
      .select('id')
      .single();
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    return (data as Row).id as string;
  }

  async save(
    pageId: string,
    page: {
      title: string;
      intro: string | null;
      introAi: IntroAi | null;
      blocks: FindingsBlock[];
    },
  ): Promise<void> {
    const { error } = await this.supabase
      .from('findings_pages')
      .update({
        title: page.title,
        intro: page.intro,
        intro_ai: page.introAi,
        draft_blocks: page.blocks,
      })
      .eq('id', pageId);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async remove(pageId: string): Promise<void> {
    const { error } = await this.supabase.from('findings_pages').delete().eq('id', pageId);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async publish(pageId: string): Promise<void> {
    const { error } = await this.supabase.rpc('publish_findings_page', { p_page_id: pageId });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async unpublish(pageId: string): Promise<void> {
    const { error } = await this.supabase.rpc('unpublish_findings_page', { p_page_id: pageId });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /** The page as a reader sees it: the published copy, or the draft (editors only). */
  async view(pageId: string, draft: boolean): Promise<RenderedPage | null> {
    const { data, error } = await this.supabase.rpc('findings_page_view', {
      p_page_id: pageId,
      p_draft: draft,
    });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return (data as RenderedPage | null) ?? null;
  }

  async listShares(pageId: string): Promise<FindingsShare[]> {
    const { data, error } = await this.supabase
      .from('findings_page_shares')
      .select('id, created_at, expires_at, revoked_at, passcode_salt')
      .eq('page_id', pageId)
      .order('created_at', { ascending: false });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return ((data ?? []) as Row[]).map((r) => ({
      id: r.id as string,
      createdAt: r.created_at as string,
      expiresAt: (r.expires_at as string | null) ?? null,
      revokedAt: (r.revoked_at as string | null) ?? null,
      hasPasscode: !!r.passcode_salt,
    }));
  }

  /** Returns the link's token. It is shown once: only its hash is stored. */
  async createShare(
    pageId: string,
    expiresAt: string | null,
    passcode: string | null,
  ): Promise<string> {
    const { data, error } = await this.supabase.rpc('create_findings_share', {
      p_page_id: pageId,
      p_expires_at: expiresAt,
      p_passcode: passcode,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    return data as string;
  }

  async revokeShare(shareId: string): Promise<void> {
    const { error } = await this.supabase
      .from('findings_page_shares')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', shareId);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async stats(pageId: string): Promise<FindingsStats> {
    const since = new Date(Date.now() - 13 * 86_400_000).toISOString().slice(0, 10);
    const [days, expands] = await Promise.all([
      this.supabase
        .from('findings_page_stats')
        .select('day, views, uniques, expands')
        .eq('page_id', pageId)
        .gte('day', since)
        .order('day'),
      this.supabase.from('findings_page_expands').select('block_id, expands').eq('page_id', pageId),
    ]);
    if (days.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, days.error);
    if (expands.error) fail(ErrorCode.RESEARCH_LOAD_FAILED, expands.error);
    const rows = (days.data ?? []) as Row[];
    return {
      views: rows.reduce((n, r) => n + (r.views as number), 0),
      uniques: rows.reduce((n, r) => n + (r.uniques as number), 0),
      expands: rows.reduce((n, r) => n + (r.expands as number), 0),
      days: rows.map((r) => ({
        day: r.day as string,
        views: r.views as number,
        uniques: r.uniques as number,
      })),
      expandsByBlock: Object.fromEntries(
        ((expands.data ?? []) as Row[]).map((r) => [r.block_id as string, r.expands as number]),
      ),
    };
  }

  async reactions(pageId: string, userId: string | undefined): Promise<FindingsReactions> {
    const { data, error } = await this.supabase
      .from('findings_page_reactions')
      .select('block_id, user_id, kind')
      .eq('page_id', pageId);
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    const counts: FindingsReactions['counts'] = {};
    const mine: FindingsReactions['mine'] = {};
    for (const r of (data ?? []) as Row[]) {
      const id = r.block_id as string;
      const kind = r.kind as ReactionKind;
      const c = (counts[id] ??= { helpful: 0, question: 0 });
      c[kind] += 1;
      if (userId && r.user_id === userId) mine[id] = kind;
    }
    return { counts, mine };
  }

  async react(pageId: string, blockId: string, kind: ReactionKind | null): Promise<void> {
    const { error } = await this.supabase.rpc('react_findings_block', {
      p_page_id: pageId,
      p_block_id: blockId,
      p_kind: kind,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }
}
