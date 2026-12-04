import 'server-only';
import { NextResponse } from 'next/server';
import { signedInUser } from '@/modules/workspace/server/invites.server';
import { PAID_PLANS, type BillingInterval, type PaidPlanId } from '../domain/plans';

/** Signed-in user, their role in the workspace and the workspace's current subscription. */
export async function billingContext(workspaceId: string) {
  const { supabase, userId } = await signedInUser();
  if (!userId)
    return {
      error: NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 }),
    } as const;
  const { data: role } = await supabase.rpc('workspace_role', { p_workspace_id: workspaceId });
  if (!role)
    return {
      error: NextResponse.json({ error: 'Workspace not found.' }, { status: 404 }),
    } as const;
  const [{ data: plan }, { data: seats }] = await Promise.all([
    supabase
      .from('workspace_plans')
      .select('plan, status, billing_interval, provider_subscription_id')
      .eq('workspace_id', workspaceId)
      .maybeSingle(),
    supabase.rpc('workspace_billing_summary', { p_workspace_id: workspaceId }),
  ]);
  const summary = (seats as { billable_seats: number }[] | null)?.[0];
  const row = plan as {
    plan: string;
    status: string;
    billing_interval: BillingInterval | null;
    provider_subscription_id: string | null;
  } | null;
  return {
    supabase,
    userId,
    role: role as string,
    billableSeats: Math.max(1, summary?.billable_seats ?? 1),
    subscriptionId:
      row && (row.status === 'active' || row.status === 'past_due')
        ? row.provider_subscription_id
        : null,
    plan: (row?.plan ?? 'free') as string,
    interval: row?.billing_interval ?? null,
  } as const;
}

export function ownerOnly() {
  return NextResponse.json({ error: 'Only the workspace owner manages billing.' }, { status: 403 });
}

export function parsePlanChoice(
  body: unknown,
): { plan: PaidPlanId; interval: BillingInterval } | null {
  const b = body as { plan?: string; interval?: string } | null;
  if (!b || !PAID_PLANS.includes(b.plan as PaidPlanId)) return null;
  if (b.interval !== 'month' && b.interval !== 'year') return null;
  return { plan: b.plan as PaidPlanId, interval: b.interval };
}
