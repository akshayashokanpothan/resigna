import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
import { mapRazorpayStatus, parseRazorpayWebhook, verifyRazorpaySignature } from './razorpay';

beforeEach(() => {
  vi.stubEnv('RAZORPAY_PLAN_PRO_MONTH', 'plan_pm');
  vi.stubEnv('RAZORPAY_PLAN_ATLAS_YEAR', 'plan_ay');
});

const body = (event: string, entity: Record<string, unknown>) =>
  JSON.stringify({ event, created_at: 1790000000, payload: { subscription: { entity } } });

describe('razorpay webhook', () => {
  it('checks the signature on the raw body', () => {
    const raw = '{"a":1}';
    const sig = createHmac('sha256', 's3cret').update(raw).digest('hex');
    expect(verifyRazorpaySignature(raw, sig, 's3cret')).toBe(true);
    expect(verifyRazorpaySignature(raw, sig, 'other')).toBe(false);
    expect(verifyRazorpaySignature(raw, null, 's3cret')).toBe(false);
    expect(verifyRazorpaySignature(raw, 'short', 's3cret')).toBe(false);
  });
  it('maps statuses', () => {
    expect(mapRazorpayStatus('active')).toBe('active');
    expect(mapRazorpayStatus('pending')).toBe('past_due');
    expect(mapRazorpayStatus('halted')).toBe('past_due');
    expect(mapRazorpayStatus('cancelled')).toBe('canceled');
    expect(mapRazorpayStatus('authenticated')).toBeNull();
  });
  it('reads plan, interval, seats and workspace from the subscription', () => {
    const u = parseRazorpayWebhook(
      body('subscription.charged', {
        id: 'sub_1',
        plan_id: 'plan_ay',
        status: 'active',
        quantity: 4,
        current_end: 1795000000,
        notes: { workspace_id: 'w1' },
      }),
      'evt_9',
    );
    expect(u?.eventId).toBe('evt_9');
    expect(u?.workspaceId).toBe('w1');
    expect(u?.state).toMatchObject({
      plan: 'atlas',
      interval: 'year',
      seats: 4,
      status: 'active',
      cancelAtPeriodEnd: null,
    });
  });
  it('falls back to the notes when the plan id is unknown', () => {
    const u = parseRazorpayWebhook(
      body('subscription.activated', {
        id: 'sub_2',
        plan_id: 'x',
        status: 'active',
        notes: { workspace_id: 'w', plan: 'pro', interval: 'month' },
      }),
      null,
    );
    expect(u?.state?.plan).toBe('pro');
    expect(u?.eventId).toContain('subscription.activated:sub_2');
  });
  it('logs but does not change plans for created or authenticated', () => {
    const u = parseRazorpayWebhook(
      body('subscription.authenticated', {
        id: 's',
        plan_id: 'plan_pm',
        status: 'authenticated',
        notes: { workspace_id: 'w' },
      }),
      'e',
    );
    expect(u?.state).toBeNull();
  });
  it('ignores bodies that are not subscriptions', () => {
    expect(parseRazorpayWebhook('{"event":"payment.failed","payload":{}}', 'e')).toBeNull();
    expect(parseRazorpayWebhook('not json', 'e')).toBeNull();
  });
});

import { updateFromSubscription, verifyCheckoutSignature } from './razorpay';

describe('checkout confirmation', () => {
  it('accepts only the browser proof signed with the key secret', () => {
    const sig = createHmac('sha256', 'key_secret').update('pay_1|sub_1').digest('hex');
    expect(verifyCheckoutSignature('pay_1', 'sub_1', sig, 'key_secret')).toBe(true);
    expect(verifyCheckoutSignature('pay_2', 'sub_1', sig, 'key_secret')).toBe(false);
    expect(verifyCheckoutSignature('pay_1', 'sub_1', sig, 'other')).toBe(false);
  });
  it('turns a subscription into a plan update', () => {
    const u = updateFromSubscription(
      'checkout.confirmed',
      {
        id: 'sub_1',
        plan_id: 'plan_ay',
        status: 'active',
        quantity: 1,
        notes: { workspace_id: 'w1' },
      },
      'confirm:sub_1:pay_1',
    );
    expect(u.workspaceId).toBe('w1');
    expect(u.state).toMatchObject({ plan: 'atlas', interval: 'year', status: 'active' });
  });
});
