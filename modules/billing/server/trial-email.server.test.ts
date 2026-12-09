import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { trialEmailConfigured, trialEmailHtml, sendTrialEmail } =
  await import('./trial-email.server');

describe('trial code email', () => {
  it('shows the code and the 10 minute limit', () => {
    const html = trialEmailHtml('048213');
    expect(html).toContain('048213');
    expect(html).toContain('10 minutes');
  });

  it('sends nothing without a key', async () => {
    const fetchImpl = vi.fn();
    expect(trialEmailConfigured({})).toBe(false);
    expect(await sendTrialEmail('a@b.co', '123456', {}, fetchImpl as never)).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('posts to Resend and reports the outcome', async () => {
    const ok = vi.fn().mockResolvedValue({ ok: true });
    expect(await sendTrialEmail('a@b.co', '123456', { RESEND_API_KEY: 'k' }, ok as never)).toBe(
      true,
    );
    const [url, init] = ok.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    const body = JSON.parse(init.body);
    expect(body.to).toEqual(['a@b.co']);
    expect(body.subject).toContain('123456');
    const refused = vi.fn().mockResolvedValue({ ok: false });
    expect(
      await sendTrialEmail('a@b.co', '123456', { RESEND_API_KEY: 'k' }, refused as never),
    ).toBe(false);
  });
});
