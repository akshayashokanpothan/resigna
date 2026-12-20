import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubEnv('NEXT_PUBLIC_RELEASE_CHANNEL', 'ga');
vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({ after: (fn: () => void) => fn() }));
vi.mock('@/lib/supabase/admin', () => ({
  hasAdminSupabase: () => true,
  createAdminSupabaseClient: vi.fn(),
}));

const sent: { to: string; subject: string; html: string }[] = [];
vi.mock('./send.server', () => ({
  emailConfigured: () => true,
  sendEmail: vi.fn(async (m: { to: string; subject: string; html: string }) => {
    sent.push(m);
    return true;
  }),
}));

const { sendWelcomeOnce, sendTrialReminders } = await import('./events.server');
const { trialEndedEmail, trialEndingEmail, welcomeEmail } = await import('./templates.server');

/** A tiny in-memory stand-in for the admin client: email_log, workspace_plans, members. */
function fakeAdmin(plans: unknown[] = []) {
  const log = new Set<string>();
  const from = (table: string) => {
    if (table === 'email_log') {
      return {
        insert: async (row: { dedupe_key: string }) =>
          log.has(row.dedupe_key)
            ? { error: { message: 'duplicate' } }
            : (log.add(row.dedupe_key), { error: null }),
        delete: () => ({ eq: async (_c: string, k: string) => void log.delete(k) }),
      };
    }
    const chain: Record<string, unknown> = {};
    const self = () => chain;
    chain.select = self;
    chain.eq = self;
    chain.gte = self;
    chain.limit = self;
    chain.lte = async () => ({ data: plans });
    chain.maybeSingle = async () => ({ data: { user_id: 'owner-1' } });
    return chain;
  };
  return {
    from,
    auth: { admin: { getUserById: async () => ({ data: { user: { email: 'o@x.co' } } }) } },
    log,
  };
}

beforeEach(() => {
  sent.length = 0;
});

describe('welcome email', () => {
  const user = { id: 'u1', email: 'a@b.co', created_at: new Date().toISOString() };

  it('goes to a new account once', async () => {
    const admin = fakeAdmin();
    expect(await sendWelcomeOnce(admin as never, user)).toBe(true);
    expect(await sendWelcomeOnce(admin as never, user)).toBe(false);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.subject).toBe('Welcome to Resigna');
  });

  it('skips an account older than two days', async () => {
    const old = { ...user, created_at: new Date(Date.now() - 5 * 86_400_000).toISOString() };
    expect(await sendWelcomeOnce(fakeAdmin() as never, old)).toBe(false);
    expect(sent).toHaveLength(0);
  });
});

describe('trial reminders', () => {
  const now = new Date('2026-12-13T03:30:00Z');
  const plans = [
    { workspace_id: 'w1', trial_ends_at: '2026-12-15T10:00:00Z' },
    { workspace_id: 'w2', trial_ends_at: '2026-12-12T10:00:00Z' },
  ];

  it('sends ending soon and ended to the owner, once each', async () => {
    const admin = fakeAdmin(plans);
    expect(await sendTrialReminders(admin as never, now)).toEqual({
      ending: 1,
      ended: 1,
      skipped: 0,
    });
    expect(sent.map((m) => m.to)).toEqual(['o@x.co', 'o@x.co']);
    expect(sent[0]!.subject).toContain('ends in 3 days');
    expect(sent[1]!.subject).toContain('has ended');
    expect(await sendTrialReminders(admin as never, now)).toEqual({
      ending: 0,
      ended: 0,
      skipped: 0,
    });
    expect(sent).toHaveLength(2);
  });
});

describe('templates', () => {
  it('use only engine names and no unsubscribe link', () => {
    const mails = [
      welcomeEmail({ name: 'Asha Rao', appUrl: 'https://a.test', trialUrl: 'https://a.test/s' }),
      trialEndingEmail({ endsOn: '15 December 2026', daysLeft: 1, billingUrl: 'https://a.test/b' }),
      trialEndedEmail({ billingUrl: 'https://a.test/b' }),
    ];
    for (const m of mails) {
      expect(m.html).not.toMatch(/sarvam|claude|anthropic|openai|gemini/i);
      expect(m.html).not.toContain('Unsubscribe');
    }
    expect(mails[0]!.html).toContain('Welcome to Resigna, Asha');
    expect(mails[1]!.subject).toContain('tomorrow');
  });
});

describe('on BA', () => {
  it('sends no notification emails and leaves the once-only key unused', async () => {
    vi.stubEnv('NEXT_PUBLIC_RELEASE_CHANNEL', 'beta');
    vi.resetModules();
    const beta = await import('./events.server');
    const admin = fakeAdmin();
    const user = { id: 'u9', email: 'a@b.co', created_at: new Date().toISOString() };
    expect(await beta.sendWelcomeOnce(admin as never, user)).toBe(false);
    expect(sent).toHaveLength(0);
    expect(admin.log.size).toBe(0);
    vi.stubEnv('NEXT_PUBLIC_RELEASE_CHANNEL', 'ga');
  });
});
