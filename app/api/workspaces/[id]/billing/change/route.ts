import { NextResponse, type NextRequest } from 'next/server';
import { planRank } from '@/modules/billing/domain/plans';
import { billingProvider } from '@/modules/billing/providers';
import { billingContext, ownerOnly, parsePlanChoice } from '@/modules/billing/server/owner.server';

/**
 * POST /api/workspaces/:id/billing/change { plan, interval }
 * Moves a subscribed workspace between Pro and Atlas in the same billing period.
 * Upgrades apply now, downgrades at the end of the paid period. The webhook updates the plan.
 */
export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const c = await billingContext(id);
  if ('error' in c) return c.error;
  if (c.role !== 'owner') return ownerOnly();
  const choice = parsePlanChoice(await request.json().catch(() => null));
  if (!choice) return NextResponse.json({ error: 'Pick a plan.' }, { status: 422 });
  if (!c.subscriptionId) return NextResponse.json({ error: 'no_subscription' }, { status: 409 });
  if (c.interval && c.interval !== choice.interval) {
    return NextResponse.json({ error: 'interval_change' }, { status: 422 });
  }
  const current = (c.plan === 'atlas' ? 'atlas' : 'pro') as 'pro' | 'atlas';
  try {
    const takesEffect = await billingProvider().changePlan({
      subscriptionId: c.subscriptionId,
      ...choice,
      seats: c.billableSeats,
      when: planRank(choice.plan) >= planRank(current) ? 'now' : 'cycle_end',
    });
    return NextResponse.json({ ok: true, takesEffect });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Could not change the plan.' },
      { status: 502 },
    );
  }
}
