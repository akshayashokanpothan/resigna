import type { BillingInterval, PlanId } from './domain/plans';

export type BillingStatus = 'none' | 'trialing' | 'active' | 'past_due' | 'canceled';

/** What the workspace has right now (workspace_billing_summary, migration 0030). */
export interface BillingSummary {
  plan: PlanId;
  /** What the workspace gets today: a lapsed trial, grace or period reads as free. */
  effectivePlan: PlanId;
  status: BillingStatus;
  interval: BillingInterval | null;
  billableSeats: number;
  paidSeats: number | null;
  trialEndsAt: string | null;
  trialUsed: boolean;
  currentPeriodEnd: string | null;
  graceEndsAt: string | null;
  cancelAtPeriodEnd: boolean;
  activeProjects: number;
  people: number;
}

export interface BillingInvoice {
  id: string;
  /** Rupees, GST included. */
  amount: number;
  status: string;
  issuedAt: string;
  url: string | null;
}
