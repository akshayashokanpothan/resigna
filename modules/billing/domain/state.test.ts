import { describe, expect, it } from 'vitest';
import type { BillingSummary } from '../types';
import { billingBanner, billingSummaryLine } from './state';

const base: BillingSummary = {
  plan: 'free',
  effectivePlan: 'free',
  status: 'none',
  interval: null,
  billableSeats: 1,
  paidSeats: null,
  trialEndsAt: null,
  trialUsed: false,
  currentPeriodEnd: null,
  graceEndsAt: null,
  cancelAtPeriodEnd: false,
  activeProjects: 1,
  people: 1,
};
const now = new Date('2026-12-10T00:00:00Z');

describe('billing banner', () => {
  it('says nothing on a plain Free workspace', () => {
    expect(billingBanner(base, now)).toBeNull();
  });
  it('counts trial days', () => {
    const b = billingBanner(
      {
        ...base,
        plan: 'pro',
        effectivePlan: 'pro',
        status: 'trialing',
        trialEndsAt: '2026-12-13T00:00:00Z',
      },
      now,
    );
    expect(b?.title).toBe('Pro trial: 3 days left');
  });
  it('explains an ended trial without deleting anything', () => {
    const b = billingBanner(
      {
        ...base,
        plan: 'pro',
        status: 'trialing',
        trialEndsAt: '2026-12-01T00:00:00Z',
        trialUsed: true,
      },
      now,
    );
    expect(b?.description).toContain('Nothing was deleted');
  });
  it('warns during the grace period, then after it', () => {
    const grace = {
      ...base,
      plan: 'atlas' as const,
      status: 'past_due' as const,
      graceEndsAt: '2026-12-14T00:00:00Z',
    };
    expect(billingBanner({ ...grace, effectivePlan: 'atlas' }, now)?.tone).toBe('danger');
    expect(billingBanner({ ...grace, effectivePlan: 'free' }, now)?.title).toContain(
      'moved to Free',
    );
  });
  it('shows the end date of a cancelled plan', () => {
    const b = billingBanner(
      {
        ...base,
        plan: 'pro',
        effectivePlan: 'pro',
        status: 'active',
        cancelAtPeriodEnd: true,
        currentPeriodEnd: '2027-01-05T00:00:00Z',
      },
      now,
    );
    expect(b?.title).toContain('ends on');
  });
});

describe('billing summary line', () => {
  it('multiplies seats by price', () => {
    const line = billingSummaryLine({
      ...base,
      plan: 'pro',
      effectivePlan: 'pro',
      status: 'active',
      interval: 'year',
      paidSeats: 3,
      currentPeriodEnd: '2027-01-05T00:00:00Z',
    });
    expect(line).toContain('3 seats × ₹7,990 = ₹23,970 a year');
  });
  it('is empty for Free', () => {
    expect(billingSummaryLine(base)).toBeNull();
  });
});
