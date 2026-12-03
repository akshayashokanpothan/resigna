import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { inviteEmailConfigured, inviteEmailHtml, sendInviteEmail } =
  await import('./invite-email.server');

const input = {
  to: 'ben@example.com',
  workspaceName: 'Acme <Research>',
  inviterName: 'Asha',
  role: 'member' as const,
  link: 'https://app.example.com/invite/abc',
};

describe('invite email', () => {
  it('escapes names and shows the role', () => {
    const html = inviteEmailHtml(input);
    expect(html).toContain('Acme &#60;Research&#62;');
    expect(html).not.toContain('<Research>');
    expect(html).toContain('Member: Does the research');
    expect(html).toContain('https://app.example.com/invite/abc');
  });

  it('sends nothing without a key', async () => {
    const fetchImpl = vi.fn();
    expect(inviteEmailConfigured({})).toBe(false);
    expect(await sendInviteEmail(input, {}, fetchImpl as never)).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('posts to Resend and reports the outcome', async () => {
    const ok = vi.fn().mockResolvedValue({ ok: true });
    expect(await sendInviteEmail(input, { RESEND_API_KEY: 'k' }, ok as never)).toBe(true);
    const [url, init] = ok.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(JSON.parse(init.body).to).toEqual(['ben@example.com']);
    const refused = vi.fn().mockResolvedValue({ ok: false });
    expect(await sendInviteEmail(input, { RESEND_API_KEY: 'k' }, refused as never)).toBe(false);
    const down = vi.fn().mockRejectedValue(new Error('offline'));
    expect(await sendInviteEmail(input, { RESEND_API_KEY: 'k' }, down as never)).toBe(false);
  });
});
