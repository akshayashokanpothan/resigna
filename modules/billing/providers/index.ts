import 'server-only';
import type { BillingProvider } from './billing-provider';
import { RazorpayProvider } from './razorpay';

/** The payment gateway in use. One today; pick by workspace region or currency later. */
export function billingProvider(): BillingProvider {
  return new RazorpayProvider();
}
export type { BillingProvider, SubscriptionUpdate, CheckoutSession } from './billing-provider';
