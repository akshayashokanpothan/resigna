import 'server-only';
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { queueExtractSource } from '@/modules/jobs/dispatch.server';
import { accessToken, fetchTranscript, listMeetings, ReconnectError } from './meetings.server';
import { PROVIDERS, matchesFilter, type MeetingProvider, type MeetingSummary } from './providers';

/**
 * Turning meetings into research sources (Phase 7d). Each meeting is a source
 * keyed by (project, provider, meeting id): importing it again updates the
 * transcript and reads it again, never a second copy. Unchanged transcripts
 * are left alone.
 */

export type ImportOutcome = 'imported' | 'updated' | 'unchanged' | 'failed';

export interface ImportResult {
  externalId: string;
  title: string;
  outcome: ImportOutcome;
  sourceId: string | null;
  error: string | null;
}

const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

export async function importMeeting(
  supabase: SupabaseClient,
  input: {
    provider: MeetingProvider;
    token: string;
    meeting: MeetingSummary;
    projectId: string;
    studyId: string;
    userId: string;
  },
): Promise<ImportResult> {
  const { meeting, provider } = input;
  const base = { externalId: meeting.externalId, title: meeting.title };
  try {
    const vtt = await fetchTranscript(provider, input.token, meeting);
    if (!vtt.trim()) throw new Error('The transcript is empty.');
    const sourceProvider = PROVIDERS[provider].sourceProvider;
    const hash = sha256(vtt);
    const now = new Date().toISOString();

    const { data: existing, error: findError } = await supabase
      .from('research_sources')
      .select('id, content_sha256')
      .eq('project_id', input.projectId)
      .eq('external_provider', sourceProvider)
      .eq('external_id', meeting.externalId)
      .maybeSingle();
    if (findError) throw new Error(findError.message);

    let sourceId: string;
    let outcome: ImportOutcome;
    if (existing) {
      sourceId = existing.id as string;
      if (existing.content_sha256 === hash)
        return { ...base, outcome: 'unchanged', sourceId, error: null };
      const { error } = await supabase
        .from('research_sources')
        .update({ content_text: vtt, content_sha256: hash, imported_at: now, status: 'pending' })
        .eq('id', sourceId)
        .eq('project_id', input.projectId);
      if (error) throw new Error(error.message);
      outcome = 'updated';
    } else {
      const { data, error } = await supabase
        .from('research_sources')
        .insert({
          project_id: input.projectId,
          study_id: input.studyId,
          title: meeting.title.slice(0, 200),
          source_type: 'interview_transcript',
          conducted_at: meeting.startedAt.slice(0, 10),
          input_method: 'import',
          content_text: vtt,
          content_sha256: hash,
          original_filename: 'transcript.vtt',
          mime_type: 'text/vtt',
          size_bytes: Buffer.byteLength(vtt, 'utf8'),
          external_provider: sourceProvider,
          external_id: meeting.externalId,
          imported_at: now,
          status: 'pending',
          created_by: input.userId,
        })
        .select('id')
        .single();
      if (error || !data) throw new Error(error?.message ?? 'Could not save the source.');
      sourceId = data.id as string;
      outcome = 'imported';
    }

    await queueExtractSource(supabase, {
      projectId: input.projectId,
      sourceId,
      userId: input.userId,
    });
    return { ...base, outcome, sourceId, error: null };
  } catch (e) {
    if (e instanceof ReconnectError) throw e;
    return {
      ...base,
      outcome: 'failed',
      sourceId: null,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

/** Imports the chosen meetings (by external id) from one connection. */
export async function importMeetings(
  supabase: SupabaseClient,
  input: {
    connection: { id: string; provider: MeetingProvider };
    projectId: string;
    studyId: string;
    userId: string;
    externalIds: string[];
  },
): Promise<ImportResult[]> {
  const token = await accessToken(supabase, input.connection);
  const meetings = await listMeetings(input.connection.provider, token);
  const wanted = new Set(input.externalIds);
  const results: ImportResult[] = [];
  for (const id of input.externalIds) {
    const meeting = meetings.find((m) => m.externalId === id);
    if (!meeting) {
      results.push({
        externalId: id,
        title: id,
        outcome: 'failed',
        sourceId: null,
        error: 'Meeting not found in the last 30 days.',
      });
      continue;
    }
    results.push(
      await importMeeting(supabase, {
        ...input,
        provider: input.connection.provider,
        token,
        meeting,
      }),
    );
  }
  return results.filter((r) => wanted.has(r.externalId));
}

/**
 * The daily check for one connection (service-role client): new meetings with
 * a ready transcript, whose title matches the filter, go to the chosen project
 * and study. Meetings already imported are skipped.
 */
export async function autoImport(
  admin: SupabaseClient,
  connection: {
    id: string;
    user_id: string;
    provider: MeetingProvider;
    auto_project_id: string;
    auto_study_id: string | null;
    auto_title_filter: string | null;
  },
): Promise<ImportResult[]> {
  // The service role skips RLS, so check the owner still belongs to the project,
  // and that the project isn't in the trash (migration 0028).
  const { data: project } = await admin
    .from('projects')
    .select('workspace_id')
    .eq('id', connection.auto_project_id)
    .is('deleted_at', null)
    .maybeSingle();
  if (!project) return [];
  const { data: member } = await admin
    .from('workspace_members')
    .select('user_id')
    .eq('workspace_id', project.workspace_id as string)
    .eq('user_id', connection.user_id)
    .maybeSingle();
  if (!member) return [];

  const token = await accessToken(admin, connection, true);
  let studyId = connection.auto_study_id;
  if (!studyId) {
    const { data } = await admin
      .from('studies')
      .select('id')
      .eq('project_id', connection.auto_project_id)
      .order('created_at')
      .limit(1)
      .maybeSingle();
    studyId = (data?.id as string | undefined) ?? null;
  }
  if (!studyId) return [];
  const meetings = (await listMeetings(connection.provider, token)).filter(
    (m) => m.transcript === 'ready' && matchesFilter(m.title, connection.auto_title_filter),
  );
  if (meetings.length === 0) return [];
  const { data: done } = await admin
    .from('research_sources')
    .select('external_id')
    .eq('project_id', connection.auto_project_id)
    .eq('external_provider', PROVIDERS[connection.provider].sourceProvider)
    .in(
      'external_id',
      meetings.map((m) => m.externalId),
    );
  const imported = new Set((done ?? []).map((r) => r.external_id as string));
  const results: ImportResult[] = [];
  for (const meeting of meetings.filter((m) => !imported.has(m.externalId)).slice(0, 20)) {
    results.push(
      await importMeeting(admin, {
        provider: connection.provider,
        token,
        meeting,
        projectId: connection.auto_project_id,
        studyId,
        userId: connection.user_id,
      }),
    );
  }
  return results;
}
