import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SubscriptionUpdate } from '../providers/billing-provider';
import { billingProvider } from '../providers';

/**
 * Records a webhook once and applies it. Returns what happened, for the response body.
 * The event is logged first, so a repeat delivery is acknowledged and skipped.
 */
export async function applyWebhook(
  admin: SupabaseClient,
  providerId: string,
  update: SubscriptionUpdate,
  payload: unknown,
): Promise<'applied' | 'logged' | 'duplicate'> {
  const { data: fresh, error } = await admin.rpc('billing_record_event', {
    p_provider: providerId,
    p_event_id: update.eventId,
    p_event_type: update.eventType,
    p_workspace_id: update.workspaceId,
    p_payload: payload,
  });
  if (error) throw new Error(error.message);
  if (!fresh) return 'duplicate';
  if (!update.state || !update.workspaceId) return 'logged';
  const s = update.state;
  const { error: applyError } = await admin.rpc('billing_apply_subscription', {
    p_workspace_id: update.workspaceId,
    p_provider: providerId,
    p_subscription_id: s.subscriptionId,
    p_customer_id: s.customerId,
    p_plan: s.plan,
    p_status: s.status,
    p_interval: s.interval,
    p_seats: s.seats,
    p_period_end: s.periodEnd,
    p_cancel_at_period_end: s.cancelAtPeriodEnd,
  });
  if (applyError) {
    // Let the gateway retry: forget the event so the retry is not seen as a duplicate.
    await admin
      .from('billing_events')
      .delete()
      .eq('provider', providerId)
      .eq('event_id', update.eventId);
    throw new Error(applyError.message);
  }
  return 'applied';
}

/** Makes the paid seat count match the people in each subscribed workspace. */
export async function syncSeats(
  admin: SupabaseClient,
): Promise<{ checked: number; changed: number; failed: number }> {
  const provider = billingProvider();
  const { data, error } = await admin.rpc('billing_seat_sync_list');
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as {
    workspace_id: string;
    provider_subscription_id: string;
    paid_seats: number | null;
    billable_seats: number;
  }[];
  let changed = 0;
  let failed = 0;
  for (const row of rows) {
    if (row.paid_seats === row.billable_seats) continue;
    try {
      await provider.setSeats(row.provider_subscription_id, row.billable_seats);
      await admin.rpc('billing_set_seats', {
        p_workspace_id: row.workspace_id,
        p_seats: row.billable_seats,
      });
      changed++;
    } catch {
      failed++;
    }
  }
  return { checked: rows.length, changed, failed };
}
