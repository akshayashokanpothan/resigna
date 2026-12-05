import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import { safeFileName } from '../domain/feedback.domain';
import type { IssueReport, NewIssueReport } from '../types/feedback.types';

const BUCKET = 'issue-screenshots';
type Row = Record<string, unknown>;

/** Issue reports (migration 0032). Every call is checked by RLS. */
export class SupabaseFeedbackRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  /** Uploads the screenshots, then saves the report. Returns its reference number. */
  async submit(input: NewIssueReport): Promise<{ id: string; refNumber: number }> {
    const { data: auth } = await this.supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) {
      throw new AppError({ code: ErrorCode.UNAUTHORIZED, message: 'Not signed in' });
    }
    const id = crypto.randomUUID();

    const paths: string[] = [];
    for (const [index, file] of input.screenshots.entries()) {
      const path = `${userId}/${id}/${index + 1}-${safeFileName(file.name)}`;
      const { error } = await this.supabase.storage
        .from(BUCKET)
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) {
        if (paths.length > 0) await this.supabase.storage.from(BUCKET).remove(paths);
        throw new Error(error.message);
      }
      paths.push(path);
    }

    const { data, error } = await this.supabase
      .from('issue_reports')
      .insert({
        id,
        user_id: userId,
        workspace_id: input.workspaceId,
        category: input.category,
        priority: input.priority,
        title: input.title.trim(),
        description: input.description.trim(),
        screenshot_paths: paths,
        page_url: input.pageUrl.slice(0, 500),
        user_agent: input.userAgent.slice(0, 500),
        release_channel: input.releaseChannel,
      })
      .select('id, ref_number')
      .single();
    if (error) {
      if (paths.length > 0) await this.supabase.storage.from(BUCKET).remove(paths);
      throw new Error(error.message);
    }
    return { id: data.id as string, refNumber: data.ref_number as number };
  }

  /** The reports this person may see: their own, and their workspace's if they manage it. */
  async list(): Promise<IssueReport[]> {
    const { data, error } = await this.supabase
      .from('issue_reports')
      .select(
        'id, ref_number, category, priority, status, title, description, screenshot_paths, page_url, created_at',
      )
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map((r) => ({
      id: r.id as string,
      refNumber: r.ref_number as number,
      category: r.category as IssueReport['category'],
      priority: r.priority as IssueReport['priority'],
      status: r.status as IssueReport['status'],
      title: r.title as string,
      description: r.description as string,
      screenshotCount: ((r.screenshot_paths as string[] | null) ?? []).length,
      pageUrl: (r.page_url as string | null) ?? null,
      createdAt: r.created_at as string,
    }));
  }
}
