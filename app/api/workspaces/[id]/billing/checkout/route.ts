import { NextResponse, type NextRequest } from 'next/server';
import { billingProvider } from '@/modules/billing/providers';
import { billingContext, ownerOnly, parsePlanChoice } from '@/modules/billing/server/owner.server';

/**
 * POST /api/workspaces/:id/billing/checkout { plan, interval }
 * The owner starts a subscription. Creates it with the payment gateway and returns what the
 * browser needs to open the payment window. The plan changes only when the gateway's webhook says
 * the payment went through.
 */
export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const c = await billingContext(id);
  if ('error' in c) return c.error;
  if (c.role !== 'owner') return ownerOnly();
  const choice = parsePlanChoice(await request.json().catch(() => null));
  if (!choice)
    return NextResponse.json({ error: 'Pick a plan and billing period.' }, { status: 422 });
  if (c.subscriptionId) {
    return NextResponse.json({ error: 'already_subscribed' }, { status: 409 });
  }
  const provider = billingProvider();
  if (!provider.isConfigured()) {
    return NextResponse.json({ error: 'Payments are not set up yet.' }, { status: 503 });
  }
  try {
    const session = await provider.createSubscription({
      workspaceId: id,
      ...choice,
      seats: c.billableSeats,
    });
    return NextResponse.json(session);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Could not start checkout.' },
      { status: 502 },
    );
  }
}
