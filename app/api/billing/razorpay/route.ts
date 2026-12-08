import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { billingProvider } from '@/modules/billing/providers';
import { applyWebhook } from '@/modules/billing/server/billing.server';

/**
 * POST /api/billing/razorpay: Razorpay's webhook. The signature is checked on the raw
 * body; the event is stored once and applied to the workspace's plan (migration 0030).
 * Needs RAZORPAY_WEBHOOK_SECRET and SUPABASE_SECRET_KEY.
 */
export async function POST(request: Request) {
  const provider = billingProvider();
  const raw = await request.text();
  const signature = request.headers.get('x-razorpay-signature');
  const verified = provider.verifyWebhook(raw, signature);
  // Diagnostic only: never log the secret, the signature or the body.
  console.info(
    `[billing-webhook] received bytes=${raw.length} signature=${signature ? 'present' : 'missing'} secret=${process.env.RAZORPAY_WEBHOOK_SECRET ? 'set' : 'unset'} verified=${verified}`,
  );
  if (!verified) {
    // Temporary diagnostic: keep one row per hour saying a call was rejected and why (no secret,
    // signature or body), so a failed delivery is visible in billing_events.
    if (hasAdminSupabase()) {
      try {
        await createAdminSupabaseClient().rpc('billing_record_event', {
          p_provider: provider.id,
          p_event_id: `diag:rejected:${new Date().toISOString().slice(0, 13)}`,
          p_event_type: 'webhook.rejected',
          p_workspace_id: null,
          p_payload: {
            bytes: raw.length,
            signature: signature ? 'present' : 'missing',
            secret: process.env.RAZORPAY_WEBHOOK_SECRET ? 'set' : 'unset',
            eventHeader: request.headers.get('x-razorpay-event-id') ?? null,
          },
        });
      } catch {
        // Diagnostic only.
      }
    }
    return NextResponse.json({ error: 'Bad signature.' }, { status: 401 });
  }
  if (!hasAdminSupabase()) {
    return NextResponse.json({ error: 'SUPABASE_SECRET_KEY is not set' }, { status: 503 });
  }
  const update = provider.parseWebhook(raw, request.headers.get('x-razorpay-event-id'));
  if (!update) return NextResponse.json({ ignored: true });
  try {
    const result = await applyWebhook(
      createAdminSupabaseClient(),
      provider.id,
      update,
      JSON.parse(raw),
    );
    return NextResponse.json({ result });
  } catch (e) {
    // 500 makes Razorpay retry.
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
