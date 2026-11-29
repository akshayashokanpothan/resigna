import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { runExtractSourceJob } from '@/modules/research/extraction/run-extraction.server';
import { EVENTS, inngest, inngestConfigured } from './inngest.server';

export type JobKind = 'extract_source';

export interface QueuedJob {
  id: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
  runner: 'inngest' | 'inline';
  errorMessage: string | null;
}

/**
 * Creates the job row and hands it to the runner: Inngest when configured,
 * otherwise inline in this request with the caller's own client (RLS applies),
 * so BA and local development work before Inngest is set up.
 * A second request while one extraction is queued or running returns that job.
 */
export async function queueExtractSource(
  userClient: SupabaseClient,
  input: { projectId: string; sourceId: string; userId: string },
): Promise<QueuedJob> {
  const runner = inngestConfigured() ? 'inngest' : 'inline';
  const { data: inserted, error } = await userClient
    .from('background_jobs')
    .insert({
      project_id: input.projectId,
      kind: 'extract_source',
      source_id: input.sourceId,
      runner,
      created_by: input.userId,
    })
    .select('id, status, runner, error_message')
    .single();

  if (error) {
    if (error.code === '23505') {
      const { data: active } = await userClient
        .from('background_jobs')
        .select('id, status, runner, error_message')
        .eq('source_id', input.sourceId)
        .eq('kind', 'extract_source')
        .in('status', ['queued', 'running'])
        .maybeSingle();
      if (active) return toJob(active);
    }
    throw new Error(`could not queue extraction: ${error.message}`);
  }

  await userClient
    .from('research_sources')
    .update({ status: 'pending', error_message: null })
    .eq('id', input.sourceId)
    .eq('project_id', input.projectId);

  if (runner === 'inngest') {
    const { ids } = await inngest.send({
      name: EVENTS.extractSource,
      data: { jobId: inserted.id },
    });
    await userClient
      .from('background_jobs')
      .update({ runner_event_id: ids[0] ?? null })
      .eq('id', inserted.id);
    return toJob(inserted);
  }

  const outcome = await runExtractSourceJob(userClient, inserted.id as string);
  return {
    id: inserted.id as string,
    status: outcome.status,
    runner,
    errorMessage: outcome.status === 'failed' ? outcome.error : null,
  };
}

function toJob(row: Record<string, unknown>): QueuedJob {
  return {
    id: row['id'] as string,
    status: row['status'] as QueuedJob['status'],
    runner: row['runner'] as QueuedJob['runner'],
    errorMessage: (row['error_message'] as string | null) ?? null,
  };
}
