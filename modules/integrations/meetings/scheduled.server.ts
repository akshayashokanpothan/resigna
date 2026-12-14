import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { accessToken, listMeetings, ReconnectError } from './meetings.server';
import { importMeeting } from './import.server';
import { matchScheduled, type MeetingProvider } from './providers';

/**
 * Scheduled imports (Google Calendar upcoming meetings). A scheduled meeting
 * waits until it is over; then, once Google has made its transcript, it is
 * imported like any other meeting. Checked whenever its owner opens the
 * meeting list and by the daily job. Given up on after 3 days.
 */

/** Wait this long after the planned end before looking (Google needs time to make the transcript). */
const SETTLE_MS = 10 * 60_000;
/** Give up this long after the planned end. */
const GIVE_UP_MS = 3 * 86_400_000;

export interface ScheduledRow {
  id: string;
  connection_id: string;
  user_id: string;
  project_id: string;
  study_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  attempts: number;
}

const COLUMNS =
  'id, connection_id, user_id, project_id, study_id, title, starts_at, ends_at, attempts';

/**
 * Imports the due meetings of one connection (those whose end has passed).
 * `supabase`: the owner's client, or the service-role client with `admin`.
 * Returns how many were imported.
 */
export async function processScheduled(
  supabase: SupabaseClient,
  connection: { id: string; provider: MeetingProvider },
  admin = false,
): Promise<number> {
  const now = Date.now();
  const { data, error } = await supabase
    .from('scheduled_meeting_imports')
    .select(COLUMNS)
    .eq('connection_id', connection.id)
    .eq('status', 'waiting')
    .lt('ends_at', new Date(now - SETTLE_MS).toISOString());
  if (error || !data?.length) return 0;
  const due = data as ScheduledRow[];

  const token = await accessToken(supabase, connection, admin);
  const meetings = await listMeetings(connection.provider, token);
  let imported = 0;
  for (const row of due) {
    const match = matchScheduled({ startsAt: row.starts_at }, meetings);
    if (!match) {
      if (now - Date.parse(row.ends_at) > GIVE_UP_MS) {
        await supabase
          .from('scheduled_meeting_imports')
          .update({
            status: 'failed',
            last_error: 'No transcript appeared within 3 days of the meeting.',
          })
          .eq('id', row.id);
      }
      continue;
    }
    try {
      const result = await importMeeting(supabase, {
        provider: connection.provider,
        token,
        meeting: { ...match, title: row.title },
        projectId: row.project_id,
        studyId: row.study_id,
        userId: row.user_id,
      });
      if (result.outcome === 'failed') {
        await supabase
          .from('scheduled_meeting_imports')
          .update({
            attempts: row.attempts + 1,
            last_error: (result.error ?? 'Import failed.').slice(0, 500),
          })
          .eq('id', row.id);
        continue;
      }
      await supabase
        .from('scheduled_meeting_imports')
        .update({ status: 'imported', source_id: result.sourceId, last_error: null })
        .eq('id', row.id);
      imported++;
    } catch (e) {
      if (e instanceof ReconnectError) throw e;
      await supabase
        .from('scheduled_meeting_imports')
        .update({
          attempts: row.attempts + 1,
          last_error: (e instanceof Error ? e.message : String(e)).slice(0, 500),
        })
        .eq('id', row.id);
    }
  }
  return imported;
}
