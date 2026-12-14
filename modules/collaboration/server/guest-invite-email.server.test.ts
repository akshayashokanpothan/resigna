import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

describe('guest invite email', () => {
  it('names the project, the role and how long access lasts', async () => {
    const { guestInviteEmailHtml } = await import('./guest-invite-email.server');
    const html = guestInviteEmailHtml({
      projectName: 'Onboarding interviews',
      workspaceName: 'Acme',
      inviterName: 'Asha',
      role: 'viewer',
      periodText: 'Your access lasts 30 days from the day you accept.',
      link: 'https://app.example.com/guest-invite/abc',
    });
    expect(html).toContain('Onboarding interviews');
    expect(html).toContain('Viewer');
    expect(html).toContain('30 days');
    expect(html).toContain('https://app.example.com/guest-invite/abc');
    expect(html).toContain('only for this email address');
  });
});
