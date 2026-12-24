import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { inviteEmail } = await import('./invite-email.server');

describe('inviteEmail', () => {
  it('greets by first name, names the study and tells replies to reply by email', () => {
    const m = inviteEmail({
      name: 'Meera Shah',
      studyTitle: 'Checkout',
      message: '',
      incentive: '',
    });
    expect(m.subject).toContain('Checkout');
    expect(m.html).toContain('Hi Meera');
    expect(m.html).toContain('Reply to this email');
    expect(m.html).toContain('applied to take part');
  });
  it('includes the incentive and the researcher message only when given', () => {
    const plain = inviteEmail({ name: 'A', studyTitle: 'S', message: '', incentive: '' });
    expect(plain.html).not.toContain('As a thank you');
    const full = inviteEmail({
      name: 'A',
      studyTitle: 'S',
      message: 'Hello there',
      incentive: '₹500 voucher',
    });
    expect(full.html).toContain('Hello there');
    expect(full.html).toContain('As a thank you: ₹500 voucher.');
  });
  it('escapes text from the researcher', () => {
    const m = inviteEmail({
      name: 'A',
      studyTitle: 'S',
      message: '<script>x</script>',
      incentive: '',
    });
    expect(m.html).not.toContain('<script>');
  });
  it('does not claim the reader has a Resigna account', () => {
    const m = inviteEmail({ name: 'A', studyTitle: 'S', message: '', incentive: '' });
    expect(m.html).not.toContain('your Resigna account');
  });
});
