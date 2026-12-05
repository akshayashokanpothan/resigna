import { NextResponse, type NextRequest } from 'next/server';
import { billingContext } from '@/modules/billing/server/owner.server';

/**
 * POST /api/workspaces/:id/billing/trial
 * The owner starts the 7-day Pro trial: no card, once per workspace (database function,
 * migration 0030).
 */
export async function POST(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const c = await billingContext(id);
  if ('error' in c) return c.error;
  const { data, error } = await c.supabase.rpc('start_workspace_trial', { p_workspace_id: id });
  if (error) {
    const m = error.message;
    const status =
      m.includes('trial_used') || m.includes('already_paid')
        ? 409
        : m.includes('owner')
          ? 403
          : 500;
    return NextResponse.json({ error: m }, { status });
  }
  return NextResponse.json({ trialEndsAt: data });
}
