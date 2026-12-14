import { createBrowserSupabaseClient } from '@/lib/supabase/client';
export type ImportOutcome = 'imported' | 'updated' | 'unchanged' | 'failed';
import type { AccountProvider, TranscriptState } from './providers';

/**
 * Meeting imports from the browser (Phase 7d). Connections are read, changed
 * and removed through RLS (owner only). Anything that needs the provider's
 * sign-in tokens goes through the server routes, so tokens never reach the
 * browser.
 */

export interface MeetingConnection {
  id: string;
  provider: AccountProvider;
  accountEmail: string | null;
  accountName: string | null;
  status: 'active' | 'needs_reconnect';
  lastError: string | null;
  autoProjectId: string | null;
  autoStudyId: string | null;
  autoTitleFilter: string | null;
  lastCheckedAt: string | null;
  createdAt: string;
}

export interface MeetingSetup {
  /** Which providers this server has app keys for. */
  providers: Record<AccountProvider, boolean>;
  /** Whether the daily check for new meetings can run. */
  dailyCheck: boolean;
}

export interface MeetingListItem {
  externalId: string;
  title: string;
  startedAt: string;
  durationMinutes: number | null;
  transcript: TranscriptState;
  /** The source it already is in this project, if any. */
  sourceId: string | null;
}

/** A Google Meet call that hasn't happened yet. */
export interface UpcomingListItem {
  eventId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  /** Set when it is already scheduled to be imported once it is over. */
  scheduledId: string | null;
}

export interface MeetingListing {
  meetings: MeetingListItem[];
  upcoming: UpcomingListItem[];
  /** The account needs to sign in again to share its calendar. */
  needsCalendar: boolean;
}

export interface MeetingImportResult {
  externalId: string;
  title: string;
  outcome: ImportOutcome;
  sourceId: string | null;
  error: string | null;
}

export interface AutoImportSettings {
  autoProjectId: string | null;
  autoStudyId: string | null;
  autoTitleFilter: string | null;
}

/** An answer from a meeting route that went wrong; `reconnect` means sign in again. */
export class MeetingRequestError extends Error {
  constructor(
    message: string,
    readonly code: 'reconnect' | 'not_configured' | null,
  ) {
    super(message);
    this.name = 'MeetingRequestError';
  }
}

type Row = Record<string, unknown>;

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new MeetingRequestError('Could not reach Resigna. Check your connection.', null);
  }
  const body = (await response.json().catch(() => ({}))) as Row;
  if (!response.ok) {
    const code = body.code === 'reconnect' || body.code === 'not_configured' ? body.code : null;
    throw new MeetingRequestError(
      typeof body.error === 'string' ? body.error : 'Something went wrong. Please try again.',
      code,
    );
  }
  return body as T;
}

export const meetingsClient = {
  async listConnections(): Promise<MeetingConnection[]> {
    const { data, error } = await createBrowserSupabaseClient()
      .from('meeting_connections')
      .select(
        'id, provider, account_email, account_name, status, last_error, auto_project_id, auto_study_id, auto_title_filter, last_checked_at, created_at',
      )
      .order('created_at');
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map((r) => ({
      id: r.id as string,
      provider: r.provider as AccountProvider,
      accountEmail: (r.account_email as string | null) ?? null,
      accountName: (r.account_name as string | null) ?? null,
      status: r.status as MeetingConnection['status'],
      lastError: (r.last_error as string | null) ?? null,
      autoProjectId: (r.auto_project_id as string | null) ?? null,
      autoStudyId: (r.auto_study_id as string | null) ?? null,
      autoTitleFilter: (r.auto_title_filter as string | null) ?? null,
      lastCheckedAt: (r.last_checked_at as string | null) ?? null,
      createdAt: r.created_at as string,
    }));
  },

  /** Disconnecting also deletes the stored sign-in (a database trigger). */
  async disconnect(id: string): Promise<void> {
    const { error } = await createBrowserSupabaseClient()
      .from('meeting_connections')
      .delete()
      .eq('id', id);
    if (error) throw new Error(error.message);
  },

  async saveAutoImport(id: string, settings: AutoImportSettings): Promise<void> {
    const filter = settings.autoTitleFilter?.trim() || null;
    const { error } = await createBrowserSupabaseClient()
      .from('meeting_connections')
      .update({
        auto_project_id: settings.autoProjectId,
        auto_study_id: settings.autoProjectId ? settings.autoStudyId : null,
        auto_title_filter: filter,
      })
      .eq('id', id);
    if (error) throw new Error(error.message);
  },

  setup(): Promise<MeetingSetup> {
    return call<MeetingSetup>('/api/integrations/meetings/status');
  },

  async meetings(connectionId: string, projectId: string): Promise<MeetingListing> {
    const body = await call<Partial<MeetingListing>>(
      `/api/integrations/meetings/connections/${connectionId}/meetings?projectId=${encodeURIComponent(projectId)}`,
    );
    return {
      meetings: body.meetings ?? [],
      upcoming: body.upcoming ?? [],
      needsCalendar: body.needsCalendar ?? false,
    };
  },

  async scheduleMeetings(
    connectionId: string,
    input: { projectId: string; studyId: string; eventIds: string[] },
  ): Promise<number> {
    const body = await call<{ scheduled: number }>(
      `/api/integrations/meetings/connections/${connectionId}/schedule`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      },
    );
    return body.scheduled;
  },

  async cancelScheduled(connectionId: string, scheduledId: string): Promise<void> {
    await call<{ ok: true }>(
      `/api/integrations/meetings/connections/${connectionId}/schedule?id=${encodeURIComponent(scheduledId)}`,
      { method: 'DELETE' },
    );
  },

  async importMeetings(
    connectionId: string,
    input: { projectId: string; studyId: string; externalIds: string[] },
  ): Promise<MeetingImportResult[]> {
    const body = await call<{ results: MeetingImportResult[] }>(
      `/api/integrations/meetings/connections/${connectionId}/import`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      },
    );
    return body.results;
  },
};

/** Where the Connect button sends people; they come back to `returnTo`. */
export function connectUrl(provider: AccountProvider, returnTo: string): string {
  return `/api/integrations/meetings/${provider}/connect?returnTo=${encodeURIComponent(returnTo)}`;
}

/** One line on what an import did, for a toast. */
export function summarizeImport(results: MeetingImportResult[]): {
  tone: 'success' | 'error';
  message: string;
} {
  const count = (o: ImportOutcome) => results.filter((r) => r.outcome === o).length;
  const parts: string[] = [];
  const imported = count('imported');
  const updated = count('updated');
  const unchanged = count('unchanged');
  const failed = count('failed');
  if (imported) parts.push(`${imported} imported`);
  if (updated) parts.push(`${updated} updated`);
  if (unchanged) parts.push(`${unchanged} already up to date`);
  if (failed) parts.push(`${failed} failed`);
  const message = parts.length ? `Meetings: ${parts.join(', ')}.` : 'No meetings imported.';
  return { tone: failed && !imported && !updated ? 'error' : 'success', message };
}
