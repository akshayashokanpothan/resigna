import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { billingProvider } from '@/modules/billing/providers';
import { applyWebhook } from '@/modules/billing/server/billing.server';
import { billingContext, ownerOnly } from '@/modules/billing/server/owner.server';

const body = z.object({
  paymentId: z.string().min(1).max(100),
  subscriptionId: z.string().min(1).max(100),
  signature: z.string().min(1).max(200),
});

/**
 * POST /api/workspaces/:id/billing/confirm { paymentId, subscriptionId, signature }
 * Called by the browser right after the payment window reports success. The signature proves the
 * payment; the subscription is then read from the gateway and applied, so the plan switches
 * even if the webhook is slow. The webhook stays the source for renewals and failures.
 */
export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const c = await billingContext(id);
  if ('error' in c) return c.error;
  if (c.role !== 'owner') return ownerOnly();
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid payment details' }, { status: 422 });
  if (!hasAdminSupabase()) {
    return NextResponse.json({ error: 'Billing is not set up yet.' }, { status: 503 });
  }
  const provider = billingProvider();
  try {
    const update = await provider.confirmCheckout(parsed.data);
    if (update.workspaceId !== id) {
      return NextResponse.json(
        { error: 'This payment belongs to another workspace.' },
        { status: 403 },
      );
    }
    if (!update.state) return NextResponse.json({ result: 'pending' });
    const result = await applyWebhook(createAdminSupabaseClient(), provider.id, update, update);
    return NextResponse.json({ result });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Could not confirm the payment.';
    return NextResponse.json(
      { error: message },
      { status: message === 'bad_signature' ? 403 : 502 },
    );
  }
}
