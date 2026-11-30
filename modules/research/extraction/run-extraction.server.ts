import 'server-only';
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ExtractionError, extractDocx, extractPdf } from './extract.server';
import { formatFor, normalizeText, type NormalizedSource } from './normalize';
import { matchSpeakers, summarizeSpeakers } from './segment';

/**
 * The extract_source job: read a source's text (from the uploaded file for PDF
 * and Word), normalize it, find its segments and speakers, and mark it ready.
 *
 * Runs with whichever client the runner gives it: the service-role client in
 * an Inngest function, or the signed-in user's client when run inline. Every
 * query is scoped by the job's project id.
 */

const SOURCES_BUCKET = 'research-sources';
const SEGMENT_BATCH = 500;

export interface ExtractionResult {
  format: string;
  segments: number;
  speakers: number;
  characters: number;
}

type JobOutcome =
  | { status: 'succeeded'; result: ExtractionResult }
  | { status: 'failed'; error: string; retryable: boolean };

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

async function check<T>(
  promise: PromiseLike<{ data: T; error: { message: string } | null }>,
  what: string,
): Promise<T> {
  const { data, error } = await promise;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

async function readSource(
  supabase: SupabaseClient,
  source: {
    content_text: string | null;
    storage_path: string | null;
    original_filename: string | null;
    mime_type: string | null;
  },
): Promise<NormalizedSource> {
  const format = formatFor(source.original_filename, source.mime_type, source.content_text);
  if (format === 'pdf' || format === 'docx') {
    if (!source.storage_path) throw new ExtractionError('The original file is missing.');
    const { data, error } = await supabase.storage
      .from(SOURCES_BUCKET)
      .download(source.storage_path);
    if (error || !data) throw new Error(`download failed: ${error?.message ?? 'no data'}`);
    const bytes = new Uint8Array(await data.arrayBuffer());
    return format === 'pdf' ? extractPdf(bytes) : extractDocx(bytes);
  }
  let raw = source.content_text;
  if (raw == null && source.storage_path) {
    const { data, error } = await supabase.storage
      .from(SOURCES_BUCKET)
      .download(source.storage_path);
    if (error || !data) throw new Error(`download failed: ${error?.message ?? 'no data'}`);
    raw = await data.text();
  }
  if (raw == null) throw new ExtractionError('This source has no text to read.');
  const normalized = normalizeText(format, raw);
  if (!normalized.text) throw new ExtractionError('This source is empty.');
  return normalized;
}

export async function runExtractSourceJob(
  supabase: SupabaseClient,
  jobId: string,
): Promise<JobOutcome> {
  const job = await check(
    supabase
      .from('background_jobs')
      .select('id, project_id, source_id, status, attempts')
      .eq('id', jobId)
      .eq('kind', 'extract_source')
      .maybeSingle(),
    'load job',
  );
  if (!job) return { status: 'failed', error: 'Job not found.', retryable: false };
  if (job.status === 'succeeded' || job.status === 'cancelled') {
    return { status: 'failed', error: `Job already ${job.status}.`, retryable: false };
  }
  const projectId = job.project_id as string;
  const sourceId = job.source_id as string;

  await check(
    supabase
      .from('background_jobs')
      .update({
        status: 'running',
        attempts: (job.attempts as number) + 1,
        started_at: new Date().toISOString(),
        finished_at: null,
        error_message: null,
      })
      .eq('id', jobId),
    'start job',
  );

  const finish = async (outcome: JobOutcome) => {
    const finishedAt = new Date().toISOString();
    await supabase
      .from('background_jobs')
      .update(
        outcome.status === 'succeeded'
          ? { status: 'succeeded', result: outcome.result, finished_at: finishedAt }
          : { status: 'failed', error_message: outcome.error, finished_at: finishedAt },
      )
      .eq('id', jobId);
    if (outcome.status === 'failed') {
      await supabase
        .from('research_sources')
        .update({ status: 'failed', error_message: outcome.error })
        .eq('id', sourceId)
        .eq('project_id', projectId);
    }
    return outcome;
  };

  try {
    const source = await check(
      supabase
        .from('research_sources')
        .select(
          'id, project_id, participant_id, content_text, storage_path, original_filename, mime_type',
        )
        .eq('id', sourceId)
        .eq('project_id', projectId)
        .maybeSingle(),
      'load source',
    );
    if (!source) return finish({ status: 'failed', error: 'Source not found.', retryable: false });

    const { count: evidenceCount } = await supabase
      .from('evidence')
      .select('id', { count: 'exact', head: true })
      .eq('source_id', sourceId);
    if ((evidenceCount ?? 0) > 0) {
      return finish({
        status: 'failed',
        error: 'This source already has evidence, so its text can’t be read again.',
        retryable: false,
      });
    }

    await check(
      supabase
        .from('research_sources')
        .update({ status: 'extracting', error_message: null })
        .eq('id', sourceId)
        .eq('project_id', projectId),
      'mark extracting',
    );

    const normalized = await readSource(supabase, source);

    await check(
      supabase
        .from('research_sources')
        .update({ status: 'normalizing' })
        .eq('id', sourceId)
        .eq('project_id', projectId),
      'mark normalizing',
    );

    // Replace the text first (segments are checked against it), then the structure.
    await check(
      supabase
        .from('source_segments')
        .delete()
        .eq('source_id', sourceId)
        .eq('project_id', projectId),
      'clear segments',
    );
    await check(
      supabase
        .from('source_speakers')
        .delete()
        .eq('source_id', sourceId)
        .eq('project_id', projectId),
      'clear speakers',
    );
    await check(
      supabase
        .from('research_sources')
        .update({
          content_text: normalized.text,
          content_sha256: sha256(normalized.text),
          normalizer: normalized.normalizer,
          normalizer_version: normalized.normalizerVersion,
        })
        .eq('id', sourceId)
        .eq('project_id', projectId),
      'save text',
    );

    for (let i = 0; i < normalized.segments.length; i += SEGMENT_BATCH) {
      const rows = normalized.segments.slice(i, i + SEGMENT_BATCH).map((s) => ({
        project_id: projectId,
        source_id: sourceId,
        ordinal: s.ordinal,
        kind: s.kind,
        start_offset: s.startOffset,
        end_offset: s.endOffset,
        speaker: s.speaker?.slice(0, 200) ?? null,
        start_ms: s.startMs,
        end_ms: s.endMs,
        page_number: s.pageNumber,
        fields: s.fields,
      }));
      await check(supabase.from('source_segments').insert(rows), 'save segments');
    }

    const speakers = summarizeSpeakers(normalized.segments, normalized.text);
    if (speakers.length > 0) {
      const participants = await check(
        supabase.from('participants').select('id, label').eq('project_id', projectId),
        'load participants',
      );
      const matches = matchSpeakers(
        speakers,
        (participants ?? []) as { id: string; label: string }[],
        source.participant_id as string | null,
      );
      await check(
        supabase.from('source_speakers').insert(
          speakers.map((s) => ({
            project_id: projectId,
            source_id: sourceId,
            speaker: s.speaker.slice(0, 200),
            participant_id: matches.get(s.speaker) ?? null,
            is_researcher: s.isResearcher,
            segment_count: s.segmentCount,
          })),
        ),
        'save speakers',
      );
    }

    await check(
      supabase
        .from('research_sources')
        .update({ status: 'ready', normalized_at: new Date().toISOString(), error_message: null })
        .eq('id', sourceId)
        .eq('project_id', projectId),
      'mark ready',
    );

    return finish({
      status: 'succeeded',
      result: {
        format: normalized.format,
        segments: normalized.segments.length,
        speakers: speakers.length,
        characters: normalized.text.length,
      },
    });
  } catch (error) {
    if (error instanceof ExtractionError) {
      return finish({ status: 'failed', error: error.message, retryable: false });
    }
    console.error('[extract_source] job failed', jobId, error);
    return finish({
      status: 'failed',
      error: 'Something went wrong while reading this source. Try again.',
      retryable: true,
    });
  }
}
