import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { purgeExpiredProjects } from '@/modules/projects/server/purge.server';

export const maxDuration = 300;

/**
 * GET /api/cron/project-trash (Vercel Cron, daily; vercel.json).
 * Removes projects that have been in the trash for 30 days: their uploaded
 * files first, then the project and everything in it (migration 0028).
 * Needs CRON_SECRET (Vercel sends it) and SUPABASE_SECRET_KEY.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
  }
  if (!hasAdminSupabase()) {
    return NextResponse.json({ skipped: 'SUPABASE_SECRET_KEY is not set' }, { status: 503 });
  }
  try {
    const admin = createAdminSupabaseClient();
    const results = await purgeExpiredProjects(admin);
    // Usage events are kept 180 days (migration 0052).
    const { data: analyticsPurged } = await admin.rpc('purge_old_analytics');
    return NextResponse.json({ purged: results, analyticsPurged: analyticsPurged ?? 0 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
