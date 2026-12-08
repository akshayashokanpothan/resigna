import { NextResponse, type NextRequest } from 'next/server';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { billingProvider } from '@/modules/billing/providers';
import { billingContext, ownerOnly } from '@/modules/billing/server/owner.server';

/**
 * POST /api/workspaces/:id/billing/cancel
 * The owner stops renewal. The plan stays until the end of the paid period, then the
 * workspace is Free. Nothing is deleted.
 */
export async function POST(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const c = await billingContext(id);
  if ('error' in c) return c.error;
  if (c.role !== 'owner') return ownerOnly();
  if (!c.subscriptionId) return NextResponse.json({ error: 'no_subscription' }, { status: 409 });
  if (!hasAdminSupabase())
    return NextResponse.json({ error: 'Billing is not set up yet.' }, { status: 503 });
  try {
    await billingProvider().cancelAtPeriodEnd(c.subscriptionId);
    await createAdminSupabaseClient().rpc('billing_set_cancel', {
      p_workspace_id: id,
      p_cancel: true,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Could not cancel.' },
      { status: 502 },
    );
  }
}
