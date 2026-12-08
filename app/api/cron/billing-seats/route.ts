import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { billingProvider } from '@/modules/billing/providers';
import { syncSeats } from '@/modules/billing/server/billing.server';

export const maxDuration = 300;

/**
 * GET /api/cron/billing-seats (Vercel Cron, daily; vercel.json).
 * Makes each subscription's seat count match the people in the workspace (viewers are free).
 * Needs CRON_SECRET, SUPABASE_SECRET_KEY and the Razorpay keys.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
  }
  if (!hasAdminSupabase() || !billingProvider().isConfigured()) {
    return NextResponse.json({ skipped: 'billing is not configured' }, { status: 503 });
  }
  try {
    return NextResponse.json(await syncSeats(createAdminSupabaseClient()));
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
