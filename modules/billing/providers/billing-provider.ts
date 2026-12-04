import type { BillingInterval, PaidPlanId } from '../domain/plans';
import type { BillingInvoice } from '../types';

/** What the webhook tells us, already in Resigna's words. */
export interface SubscriptionUpdate {
  eventId: string;
  eventType: string;
  workspaceId: string | null;
  /** Null for events that do not change the plan (created, authenticated, paused). */
  state: {
    subscriptionId: string;
    customerId: string | null;
    plan: PaidPlanId;
    status: 'active' | 'past_due' | 'canceled';
    interval: BillingInterval | null;
    seats: number | null;
    periodEnd: string | null;
    /** Null: keep what the owner chose. */
    cancelAtPeriodEnd: boolean | null;
  } | null;
}

export interface CheckoutSession {
  provider: string;
  subscriptionId: string;
  /** Public key the browser needs to open the payment window. */
  publicKey: string;
}

/**
 * A payment gateway. Razorpay first (INR, UPI AutoPay and cards); Paddle or Dodo can be
 * added for USD customers later by implementing this and nothing else.
 */
export interface BillingProvider {
  readonly id: string;
  isConfigured(): boolean;
  createSubscription(input: {
    workspaceId: string;
    plan: PaidPlanId;
    interval: BillingInterval;
    seats: number;
  }): Promise<CheckoutSession>;
  /** Stops renewal at the end of the paid period. */
  cancelAtPeriodEnd(subscriptionId: string): Promise<void>;
  changePlan(input: {
    subscriptionId: string;
    plan: PaidPlanId;
    interval: BillingInterval;
    seats: number;
    /** Upgrades apply now; downgrades at the end of the period. */
    when: 'now' | 'cycle_end';
    /** Resolves to when it takes effect: a card mandate can only change at the next renewal. */
  }): Promise<'now' | 'cycle_end'>;
  setSeats(subscriptionId: string, seats: number): Promise<void>;
  listInvoices(subscriptionId: string): Promise<BillingInvoice[]>;
  /**
   * After the payment window closes: checks the browser's proof of payment and reads the
   * subscription from the gateway, so the plan does not depend on the webhook's timing.
   */
  confirmCheckout(input: {
    paymentId: string;
    subscriptionId: string;
    signature: string;
  }): Promise<SubscriptionUpdate>;
  /** Checks the signature on the raw body. */
  verifyWebhook(rawBody: string, signature: string | null): boolean;
  parseWebhook(rawBody: string, eventId: string | null): SubscriptionUpdate | null;
}
