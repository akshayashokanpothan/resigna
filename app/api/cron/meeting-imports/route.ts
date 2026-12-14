import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { autoImport } from '@/modules/integrations/meetings/import.server';
import { processScheduled } from '@/modules/integrations/meetings/scheduled.server';
import { ReconnectError } from '@/modules/integrations/meetings/meetings.server';
import type { MeetingProvider } from '@/modules/integrations/meetings/providers';

export const maxDuration = 300;

/**
 * GET /api/cron/meeting-imports (Vercel Cron, daily; vercel.json).
 * For every connection with auto-import on, imports new meetings with a
 * transcript into the chosen project, before Google deletes transcripts
 * (30 days). Needs CRON_SECRET (Vercel sends it) and SUPABASE_SECRET_KEY.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
  }
  if (!hasAdminSupabase()) {
    return NextResponse.json({ skipped: 'SUPABASE_SECRET_KEY is not set' }, { status: 503 });
  }
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from('meeting_connections')
    .select('id, user_id, provider, auto_project_id, auto_study_id, auto_title_filter')
    .eq('status', 'active')
    .not('auto_project_id', 'is', null)
    .order('last_checked_at', { ascending: true, nullsFirst: true })
    .limit(50);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const summary: { connectionId: string; imported: number; failed: number; error?: string }[] = [];
  for (const row of data ?? []) {
    const connection = {
      id: row.id as string,
      user_id: row.user_id as string,
      provider: row.provider as MeetingProvider,
      auto_project_id: row.auto_project_id as string,
      auto_study_id: (row.auto_study_id as string | null) ?? null,
      auto_title_filter: (row.auto_title_filter as string | null) ?? null,
    };
    try {
      const results = await autoImport(admin, connection);
      await admin
        .from('meeting_connections')
        .update({ last_checked_at: new Date().toISOString(), last_error: null })
        .eq('id', connection.id);
      summary.push({
        connectionId: connection.id,
        imported: results.filter((r) => r.outcome === 'imported' || r.outcome === 'updated').length,
        failed: results.filter((r) => r.outcome === 'failed').length,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await admin
        .from('meeting_connections')
        .update({
          last_checked_at: new Date().toISOString(),
          last_error: message.slice(0, 500),
          ...(e instanceof ReconnectError ? { status: 'needs_reconnect' } : {}),
        })
        .eq('id', connection.id);
      summary.push({ connectionId: connection.id, imported: 0, failed: 0, error: message });
    }
  }

  // Scheduled (upcoming) meetings that are over: one pass per connection that has any waiting.
  const { data: waiting } = await admin
    .from('scheduled_meeting_imports')
    .select('connection_id')
    .eq('status', 'waiting')
    .lt('ends_at', new Date().toISOString())
    .limit(200);
  let scheduledImported = 0;
  for (const id of new Set((waiting ?? []).map((r) => r.connection_id as string))) {
    try {
      scheduledImported += await processScheduled(admin, { id, provider: 'google' }, true);
    } catch (e) {
      if (e instanceof ReconnectError) {
        await admin.from('meeting_connections').update({ status: 'needs_reconnect' }).eq('id', id);
      }
    }
  }
  return NextResponse.json({ checked: summary.length, summary, scheduledImported });
}
