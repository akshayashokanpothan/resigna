// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { getAIProvider } = await import('./index');
const { SwitchingProvider } = await import('./switching.provider');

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

describe('getAIProvider: platform engine switches', () => {
  it('uses Resigna Basic for a paid workspace while Motif is switched off', () => {
    const provider = getAIProvider(
      { ...paid, disabledEngines: ['motif'] },
      { VERCEL_ENV: 'production', SARVAM_API_KEY: 'k', ANTHROPIC_API_KEY: 'a' },
    );
    expect(provider.free).toBe(true);
  });

  it('adds no deep engine while Chorus is switched off', () => {
    const env = { VERCEL_ENV: 'production', SARVAM_API_KEY: 'k', ANTHROPIC_API_KEY: 'a' };
    const on = getAIProvider({ ...paid, deepRunsLimit: 10, deepRunsUsed: 0 }, env);
    const off = getAIProvider(
      { ...paid, deepRunsLimit: 10, deepRunsUsed: 0, disabledEngines: ['chorus'] },
      env,
    );
    expect(on).toBeInstanceOf(SwitchingProvider);
    expect(off).not.toBeInstanceOf(SwitchingProvider);
    expect(off.id).toBe('sarvam');
  });
});
