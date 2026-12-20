// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { getAIProvider } = await import('./index');

const free = { inferenceRegion: 'global' as const, plan: 'free' as const };
const paid = { inferenceRegion: 'global' as const, plan: 'paid' as const };

describe('getAIProvider: Motif for paid plans', () => {
  it('uses Motif (Sarvam) for a paid workspace on production when the key is set', () => {
    const provider = getAIProvider(paid, { VERCEL_ENV: 'production', SARVAM_API_KEY: 'k' });
    expect(provider.id).toBe('sarvam');
    expect(provider.free).not.toBe(true);
  });

  it('keeps a Free workspace on Resigna Basic', () => {
    const provider = getAIProvider(free, {
      VERCEL_ENV: 'production',
      SARVAM_API_KEY: 'k',
      AI_PROVIDER: 'sarvam',
    });
    expect(provider.free).toBe(true);
  });

  it('falls back to Claude for a paid workspace when the server has no Sarvam key', () => {
    const provider = getAIProvider(paid, { VERCEL_ENV: 'production', ANTHROPIC_API_KEY: 'k' });
    expect(provider.id).toBe('anthropic');
  });

  it('falls back to Resigna Basic for a paid workspace with no engine keys', () => {
    expect(getAIProvider(paid, { VERCEL_ENV: 'production' }).free).toBe(true);
  });
});
