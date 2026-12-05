import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { getAIProvider } = await import('./index');

const base = { inferenceRegion: 'global' as const, plan: 'free' as const };

describe('getAIProvider with early-access AI', () => {
  it('uses Sarvam on production when the workspace opted in and the key is set', () => {
    const provider = getAIProvider(
      { ...base, earlyAccessAi: true },
      { VERCEL_ENV: 'production', SARVAM_API_KEY: 'k' },
    );
    expect(provider.id).toBe('sarvam');
    expect(provider.free).not.toBe(true);
  });

  it('stays on Resigna Basic when the workspace did not opt in', () => {
    const provider = getAIProvider(
      { ...base, earlyAccessAi: false },
      { VERCEL_ENV: 'production', SARVAM_API_KEY: 'k', AI_PROVIDER: 'sarvam' },
    );
    expect(provider.free).toBe(true);
  });

  it('falls back to Resigna Basic when opted in but the server has no key', () => {
    const provider = getAIProvider({ ...base, earlyAccessAi: true }, { VERCEL_ENV: 'production' });
    expect(provider.free).toBe(true);
  });
});
