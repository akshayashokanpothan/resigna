import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { BillingInterval, PaidPlanId } from '../domain/plans';
import type { BillingInvoice } from '../types';
import type { BillingProvider, CheckoutSession, SubscriptionUpdate } from './billing-provider';

const API = 'https://api.razorpay.com/v1';

/** Razorpay plan ids, created once in the dashboard (per seat, GST inclusive) and set in Vercel. */
function planEnv(plan: PaidPlanId, interval: BillingInterval): string | undefined {
  const key = `RAZORPAY_PLAN_${plan.toUpperCase()}_${interval === 'year' ? 'YEAR' : 'MONTH'}`;
  return process.env[key];
}

const PLAN_KEYS: [PaidPlanId, BillingInterval][] = [
  ['pro', 'month'],
  ['pro', 'year'],
  ['atlas', 'month'],
  ['atlas', 'year'],
];

/** Which Resigna plan and interval a Razorpay plan id stands for. */
export function planFromRazorpayId(
  planId: string | undefined,
): { plan: PaidPlanId; interval: BillingInterval } | null {
  if (!planId) return null;
  for (const [plan, interval] of PLAN_KEYS) {
    if (planEnv(plan, interval) === planId) return { plan, interval };
  }
  return null;
}

/** Razorpay subscription status → Resigna's. Null means "no change to the plan". */
export function mapRazorpayStatus(status: string): 'active' | 'past_due' | 'canceled' | null {
  switch (status) {
    case 'active':
      return 'active';
    case 'pending': // a charge failed, Razorpay is retrying
    case 'halted': // retries ran out
      return 'past_due';
    case 'cancelled':
    case 'completed':
    case 'expired':
      return 'canceled';
    default:
      return null; // created, authenticated, paused
  }
}

interface RzpSubscription {
  id: string;
  plan_id?: string;
  customer_id?: string | null;
  status: string;
  quantity?: number;
  current_end?: number | null;
  notes?: Record<string, string> | unknown[];
}

/** Turns a webhook body into a SubscriptionUpdate. Pure, so it can be tested. */
export function parseRazorpayWebhook(
  rawBody: string,
  eventId: string | null,
): SubscriptionUpdate | null {
  let body: {
    event?: string;
    created_at?: number;
    payload?: { subscription?: { entity?: RzpSubscription } };
  };
  try {
    body = JSON.parse(rawBody);
  } catch {
    return null;
  }
  const entity = body.payload?.subscription?.entity;
  if (!body.event || !entity) return null;
  return updateFromSubscription(
    body.event,
    entity,
    eventId ?? `${body.event}:${entity.id}:${body.created_at ?? ''}`,
  );
}

/** A Razorpay subscription in Resigna's words. Pure, so it can be tested. */
export function updateFromSubscription(
  eventType: string,
  entity: RzpSubscription,
  eventId: string,
): SubscriptionUpdate {
  const notes = (Array.isArray(entity.notes) ? {} : (entity.notes ?? {})) as Record<string, string>;
  const mapped = planFromRazorpayId(entity.plan_id);
  const plan = mapped?.plan ?? (notes.plan === 'pro' || notes.plan === 'atlas' ? notes.plan : null);
  const status = mapRazorpayStatus(entity.status);
  return {
    eventId,
    eventType,
    workspaceId: notes.workspace_id ?? null,
    state:
      plan && status
        ? {
            subscriptionId: entity.id,
            customerId: entity.customer_id ?? null,
            plan,
            status,
            interval:
              mapped?.interval ??
              (notes.interval === 'year' || notes.interval === 'month' ? notes.interval : null),
            seats: typeof entity.quantity === 'number' ? entity.quantity : null,
            periodEnd: entity.current_end
              ? new Date(entity.current_end * 1000).toISOString()
              : null,
            cancelAtPeriodEnd: null,
          }
        : null,
  };
}

export function verifyRazorpaySignature(
  rawBody: string,
  signature: string | null,
  secret: string,
): boolean {
  if (!signature) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The browser's proof that a payment was made: HMAC of "payment_id|subscription_id" with the key secret. */
export function verifyCheckoutSignature(
  paymentId: string,
  subscriptionId: string,
  signature: string,
  secret: string,
): boolean {
  return verifyRazorpaySignature(`${paymentId}|${subscriptionId}`, signature, secret);
}

export class RazorpayProvider implements BillingProvider {
  readonly id = 'razorpay';

  isConfigured(): boolean {
    return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const auth = Buffer.from(
      `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`,
    ).toString('base64');
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({}))) as { error?: { description?: string } } & T;
    if (!res.ok) throw new Error(data.error?.description ?? `Razorpay answered ${res.status}`);
    return data;
  }

  private requirePlan(plan: PaidPlanId, interval: BillingInterval): string {
    const id = planEnv(plan, interval);
    if (!id)
      throw new Error(
        `RAZORPAY_PLAN_${plan.toUpperCase()}_${interval === 'year' ? 'YEAR' : 'MONTH'} is not set`,
      );
    return id;
  }

  async createSubscription(input: {
    workspaceId: string;
    plan: PaidPlanId;
    interval: BillingInterval;
    seats: number;
  }): Promise<CheckoutSession> {
    const sub = await this.call<RzpSubscription>('POST', '/subscriptions', {
      plan_id: this.requirePlan(input.plan, input.interval),
      quantity: Math.max(1, input.seats),
      // Ten years of renewals; the customer cancels any time from Resigna.
      total_count: input.interval === 'year' ? 10 : 120,
      customer_notify: 1,
      notes: { workspace_id: input.workspaceId, plan: input.plan, interval: input.interval },
    });
    return { provider: this.id, subscriptionId: sub.id, publicKey: process.env.RAZORPAY_KEY_ID! };
  }

  async cancelAtPeriodEnd(subscriptionId: string): Promise<void> {
    await this.call('POST', `/subscriptions/${subscriptionId}/cancel`, { cancel_at_cycle_end: 1 });
  }

  /**
   * Changes a subscription now, or at the end of the period when Razorpay refuses (a card
   * mandate cannot be changed in the middle of a period). Returns when it takes effect.
   */
  private async patch(
    subscriptionId: string,
    body: Record<string, unknown>,
    when: 'now' | 'cycle_end',
  ): Promise<'now' | 'cycle_end'> {
    try {
      await this.call('PATCH', `/subscriptions/${subscriptionId}`, {
        ...body,
        schedule_change_at: when,
      });
      return when;
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      if (when === 'now' && /mandate|immediately/i.test(message)) {
        await this.call('PATCH', `/subscriptions/${subscriptionId}`, {
          ...body,
          schedule_change_at: 'cycle_end',
        });
        return 'cycle_end';
      }
      throw e;
    }
  }

  async changePlan(input: {
    subscriptionId: string;
    plan: PaidPlanId;
    interval: BillingInterval;
    seats: number;
    when: 'now' | 'cycle_end';
  }): Promise<'now' | 'cycle_end'> {
    return this.patch(
      input.subscriptionId,
      {
        plan_id: this.requirePlan(input.plan, input.interval),
        quantity: Math.max(1, input.seats),
        customer_notify: 1,
      },
      input.when,
    );
  }

  async setSeats(subscriptionId: string, seats: number): Promise<void> {
    await this.patch(subscriptionId, { quantity: Math.max(1, seats) }, 'now');
  }

  async listInvoices(subscriptionId: string): Promise<BillingInvoice[]> {
    const data = await this.call<{
      items: {
        id: string;
        amount: number;
        status: string;
        date?: number;
        created_at: number;
        short_url?: string;
      }[];
    }>('GET', `/invoices?subscription_id=${encodeURIComponent(subscriptionId)}&count=24`);
    return (data.items ?? []).map((i) => ({
      id: i.id,
      amount: i.amount / 100,
      status: i.status,
      issuedAt: new Date((i.date ?? i.created_at) * 1000).toISOString(),
      url: i.short_url ?? null,
    }));
  }

  async confirmCheckout(input: {
    paymentId: string;
    subscriptionId: string;
    signature: string;
  }): Promise<SubscriptionUpdate> {
    const secret = process.env.RAZORPAY_KEY_SECRET ?? '';
    if (
      !secret ||
      !verifyCheckoutSignature(input.paymentId, input.subscriptionId, input.signature, secret)
    ) {
      throw new Error('bad_signature');
    }
    const sub = await this.call<RzpSubscription>('GET', `/subscriptions/${input.subscriptionId}`);
    return updateFromSubscription(
      'checkout.confirmed',
      sub,
      `confirm:${input.subscriptionId}:${input.paymentId}`,
    );
  }

  verifyWebhook(rawBody: string, signature: string | null): boolean {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    return Boolean(secret) && verifyRazorpaySignature(rawBody, signature, secret!);
  }

  parseWebhook(rawBody: string, eventId: string | null): SubscriptionUpdate | null {
    return parseRazorpayWebhook(rawBody, eventId);
  }
}
