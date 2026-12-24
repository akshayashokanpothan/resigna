import { formatIST } from '@/shared/utils/ist';
import type { BillingSummary } from '../types';
import { PLANS, formatInr, periodPrice } from './plans';

export type BillingBannerTone = 'info' | 'warning' | 'danger';

export interface BillingBanner {
  tone: BillingBannerTone;
  title: string;
  description: string;
}

const dateText = (iso: string | null) =>
  iso ? formatIST(iso, { day: 'numeric', month: 'long', year: 'numeric' }) : '';

/** The screen's states, in words. Null when nothing needs saying. */
export function billingBanner(s: BillingSummary, now = new Date()): BillingBanner | null {
  const name = PLANS[s.plan].name;
  if (s.status === 'trialing' && s.effectivePlan !== 'free') {
    const days = Math.max(
      1,
      Math.ceil((new Date(s.trialEndsAt ?? now).getTime() - now.getTime()) / 86_400_000),
    );
    return {
      tone: 'info',
      title: `Pro trial: ${days} ${days === 1 ? 'day' : 'days'} left`,
      description: `Your trial ends on ${dateText(s.trialEndsAt)}. No card is on file; pick a plan before then to keep Motif.`,
    };
  }
  if (s.status === 'trialing') {
    return {
      tone: 'warning',
      title: 'Your Pro trial has ended',
      description:
        'You are on Free. Nothing was deleted; AI is back to Resigna Basic. Pick a plan to continue with Motif.',
    };
  }
  if (s.status === 'past_due' && s.effectivePlan !== 'free') {
    return {
      tone: 'danger',
      title: 'Your last payment did not go through',
      description: `${name} stays on until ${dateText(s.graceEndsAt)}. Update your payment method with Razorpay, or the workspace moves to Free then (nothing is deleted).`,
    };
  }
  if (s.status === 'past_due') {
    return {
      tone: 'warning',
      title: 'Payment failed, workspace moved to Free',
      description:
        'Your data is untouched and AI is back to Resigna Basic. Subscribe again to restore your plan.',
    };
  }
  if (s.status === 'canceled' && s.effectivePlan !== 'free') {
    return {
      tone: 'warning',
      title: `${name} ends on ${dateText(s.currentPeriodEnd)}`,
      description:
        'Your subscription is cancelled. You keep everything until then, after which the workspace moves to Free.',
    };
  }
  if (s.status === 'active' && s.cancelAtPeriodEnd) {
    return {
      tone: 'warning',
      title: `${name} ends on ${dateText(s.currentPeriodEnd)}`,
      description:
        'You cancelled. You keep your plan until then, after which the workspace moves to Free.',
    };
  }
  if (s.status === 'canceled') {
    return {
      tone: 'info',
      title: 'Your subscription ended',
      description: 'The workspace is on Free. Nothing was deleted.',
    };
  }
  return null;
}

/** The sentence under the plan name: what is charged and when. */
export function billingSummaryLine(s: BillingSummary): string | null {
  if (s.status !== 'active' && s.status !== 'past_due') return null;
  if (s.plan === 'free' || !s.interval) return null;
  const seats = s.paidSeats ?? s.billableSeats;
  const total = periodPrice(s.plan, s.interval) * seats;
  const per = s.interval === 'year' ? 'year' : 'month';
  const next = s.cancelAtPeriodEnd
    ? `Ends ${dateText(s.currentPeriodEnd)}`
    : `Renews ${dateText(s.currentPeriodEnd)}`;
  return `${seats} ${seats === 1 ? 'seat' : 'seats'} × ${formatInr(periodPrice(s.plan, s.interval))} = ${formatInr(total)} a ${per}, GST included. ${next}.`;
}
