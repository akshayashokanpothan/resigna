import { NextResponse, type NextRequest } from 'next/server';
import { billingContext } from '@/modules/billing/server/owner.server';
import {
  sendTrialCode,
  sessionEmail,
  trialCodeFailure,
} from '@/modules/billing/server/trial-otp.server';

/**
 * POST /api/workspaces/:id/billing/trial/code
 * Step 1 of the Pro trial: email a one-time code to the owner. Nothing starts yet.
 */
export async function POST(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const c = await billingContext(id);
  if ('error' in c) return c.error;
  if (c.role !== 'owner') return trialCodeFailure('Only the workspace owner starts a trial.', 403);
  const { data: available } = await c.supabase.rpc('trial_available');
  if (available === false) return trialCodeFailure('trial_used', 409);
  const email = await sessionEmail();
  if (!email) return trialCodeFailure('no_email', 422);
  const failed = await sendTrialCode(email, c.userId);
  if (failed) return failed;
  return NextResponse.json({ sentTo: email });
}
