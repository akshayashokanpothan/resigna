import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { renderEmail } = await import('./layout.server');
const { sendEmail, DEFAULT_EMAIL_FROM } = await import('./send.server');

describe('email layout', () => {
  it('escapes text and omits unsubscribe on transactional emails', () => {
    const html = renderEmail({
      heading: 'Hi <b>',
      paragraphs: ['A & B'],
      button: { label: 'Go', url: 'https://x.test/?a=1&b=2' },
      unsubscribeUrl: 'https://x.test/u',
    });
    expect(html).toContain('Hi &#60;b&#62;');
    expect(html).toContain('A &#38; B');
    expect(html).not.toContain('Unsubscribe');
    expect(html).toContain('/privacy');
  });

  it('adds an unsubscribe link on lifecycle emails', () => {
    const html = renderEmail({
      heading: 'News',
      paragraphs: ['x'],
      kind: 'lifecycle',
      unsubscribeUrl: 'https://x.test/u',
    });
    expect(html).toContain('Unsubscribe');
    expect(html).toContain('https://x.test/u');
  });
});

describe('sendEmail', () => {
  const msg = { to: 'a@b.co', subject: 'S', html: '<p>x</p>' };

  it('sends from the resigna.space sender with a reply-to', async () => {
    expect(DEFAULT_EMAIL_FROM).toBe('Resigna <no-reply@mail.resigna.space>');
    const ok = vi.fn().mockResolvedValue({ ok: true });
    expect(await sendEmail(msg, { RESEND_API_KEY: 'k' }, ok as never)).toBe(true);
    const body = JSON.parse(ok.mock.calls[0]![1].body);
    expect(body.from).toBe(DEFAULT_EMAIL_FROM);
    expect(body.reply_to).toBe('support@resigna.space');
  });

  it('honours RESEND_FROM and logs a refusal without the address', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const refused = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ message: 'domain not verified' }),
    });
    expect(
      await sendEmail(msg, { RESEND_API_KEY: 'k', RESEND_FROM: 'X <x@y.z>' }, refused as never),
    ).toBe(false);
    expect(JSON.parse(refused.mock.calls[0]![1].body).from).toBe('X <x@y.z>');
    expect(err.mock.calls[0]![0]).toContain('403');
    expect(String(err.mock.calls[0]![0])).not.toContain('a@b.co');
    err.mockRestore();
  });

  it('sends nothing without a key', async () => {
    const f = vi.fn();
    expect(await sendEmail(msg, {}, f as never)).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});
