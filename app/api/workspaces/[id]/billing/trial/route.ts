import { NextResponse, type NextRequest } from 'next/server';
import { after } from 'next/server';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { sendTrialStarted } from '@/modules/email/server/events.server';
import { billingContext } from '@/modules/billing/server/owner.server';
import {
  checkTrialCode,
  sessionEmail,
  trialCodeFailure,
} from '@/modules/billing/server/trial-otp.server';

/**
 * POST /api/workspaces/:id/billing/trial  { code }
 * Step 2: the owner enters the emailed code; when it is right, the 7-day Pro trial starts
 * (no card; once per person and once per workspace, database function, migrations 0030 and
 * 0041).
 */
export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const c = await billingContext(id);
  if ('error' in c) return c.error;
  if (c.role !== 'owner') return trialCodeFailure('Only the workspace owner starts a trial.', 403);

  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const code = typeof body?.code === 'string' ? body.code.replace(/\s+/g, '') : '';
  if (!/^\d{6,8}$/.test(code)) return trialCodeFailure('wrong_code', 422);
  const email = await sessionEmail();
  if (!email) return trialCodeFailure('no_email', 422);

  // Check the person has not had a trial before spending the code.
  const { data: available } = await c.supabase.rpc('trial_available');
  if (available === false) return trialCodeFailure('trial_used', 409);

  const failed = await checkTrialCode(c.userId, code);
  if (failed) return failed;

  const { data, error } = await c.supabase.rpc('start_workspace_trial', { p_workspace_id: id });
  if (error) {
    const m = error.message;
    const status =
      m.includes('trial_used') || m.includes('already_paid')
        ? 409
        : m.includes('not_verified')
          ? 422
          : m.includes('owner')
            ? 403
            : 500;
    return NextResponse.json({ error: m }, { status });
  }
  if (typeof data === 'string' && hasAdminSupabase()) {
    after(async () => {
      try {
        await sendTrialStarted(createAdminSupabaseClient(), {
          userId: c.userId,
          email,
          workspaceId: id,
          trialEndsAt: data,
        });
      } catch {
        // The trial has started; a missed email must not break it.
      }
    });
  }
  return NextResponse.json({ trialEndsAt: data });
}
