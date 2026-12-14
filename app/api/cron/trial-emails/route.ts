import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { emailConfigured } from '@/modules/email/server/send.server';
import { sendTrialReminders } from '@/modules/email/server/events.server';

export const maxDuration = 120;

/**
 * GET /api/cron/trial-emails (Vercel Cron, daily; vercel.json).
 * Sends the "trial ends soon" and "trial ended" emails to workspace owners, once per trial.
 * Needs CRON_SECRET, SUPABASE_SECRET_KEY and RESEND_API_KEY.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
  }
  if (!hasAdminSupabase() || !emailConfigured()) {
    return NextResponse.json({ skipped: 'email is not configured' }, { status: 503 });
  }
  try {
    return NextResponse.json(await sendTrialReminders(createAdminSupabaseClient()));
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
