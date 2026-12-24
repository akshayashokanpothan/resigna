// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { getAIProvider } = await import('./index');
const { FallbackProvider, bedrockConfigured, createBedrockProvider } =
  await import('./bedrock.provider');
const { ProviderError, canonicalModel, costOf } = await import('./anthropic.provider');
const { isChorusModel } = await import('../deep');

const paid = {
  inferenceRegion: 'global' as const,
  plan: 'paid' as const,
  deepRunsLimit: 10,
  deepRunsUsed: 0,
};
const base = { VERCEL_ENV: 'production', SARVAM_API_KEY: 'k' };
const aws = { AWS_BEARER_TOKEN_BEDROCK: 'b', AWS_REGION: 'ap-south-1' };

const task = { tier: 'deep' } as never;
const result = (model: string) => ({
  output: {},
  usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0 },
  model,
});
const zero = { input: 1_000_000, output: 0, cacheRead: 0, cacheWrite: 0 };

describe('Bedrock model names', () => {
  it('strips Bedrock prefixes and versions', () => {
    expect(canonicalModel('global.anthropic.claude-sonnet-5-5')).toBe('claude-sonnet-5-5');
    expect(canonicalModel('anthropic.claude-opus-5-5-v1:0')).toBe('claude-opus-5-5');
    expect(canonicalModel('claude-haiku-5-5')).toBe('claude-haiku-5-5');
  });
  it('prices a Bedrock model like the same model on Anthropic', () => {
    expect(costOf('global.anthropic.claude-sonnet-5-5', zero)).toBe(
      costOf('claude-sonnet-5-5', zero),
    );
  });
  it('counts a Bedrock run as a deep (Chorus) run', () => {
    expect(isChorusModel('global.anthropic.claude-opus-5-5')).toBe(true);
    expect(isChorusModel('sarvam-105b')).toBe(false);
  });
});

describe('Chorus route', () => {
  it('knows when AWS credentials are set', () => {
    expect(bedrockConfigured({})).toBe(false);
    expect(bedrockConfigured(aws)).toBe(true);
    expect(bedrockConfigured({ AWS_ACCESS_KEY_ID: 'a', AWS_SECRET_ACCESS_KEY: 's' })).toBe(true);
    expect(bedrockConfigured({ AWS_ACCESS_KEY_ID: 'a' })).toBe(false);
  });
  it('builds a Bedrock provider that records as bedrock', () => {
    expect(createBedrockProvider(aws).id).toBe('bedrock');
  });
  it('adds Chorus from Bedrock alone', () => {
    const p = getAIProvider(paid, { ...base, ...aws });
    expect(p.id).toBe('sarvam');
    expect(typeof p.preflight).toBe('function');
  });
  it('adds no Chorus without either route', () => {
    expect(typeof getAIProvider(paid, base).preflight).toBe('undefined');
  });
});

describe('FallbackProvider', () => {
  const make = (first: () => unknown) => {
    const primary = { id: 'bedrock', name: 'Motif', runTask: vi.fn(async () => first()) };
    const secondary = {
      id: 'anthropic',
      name: 'Motif',
      runTask: vi.fn(async () => result('direct')),
    };
    return { primary, secondary, p: new FallbackProvider(primary as never, secondary as never) };
  };
  it('uses the primary when it works', async () => {
    const { p, secondary } = make(() => result('bedrock'));
    expect((await p.runTask(task, {})).model).toBe('bedrock');
    expect(secondary.runTask).not.toHaveBeenCalled();
  });
  it('falls back when the primary route fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { p } = make(() => {
      throw Object.assign(new Error('credit'), { status: 400 });
    });
    expect((await p.runTask(task, {})).model).toBe('direct');
  });
  it('does not fall back on a refusal or cut-off reply', async () => {
    const { p, secondary } = make(() => {
      throw new ProviderError('refused', result('x').usage, 'x');
    });
    await expect(p.runTask(task, {})).rejects.toBeInstanceOf(ProviderError);
    expect(secondary.runTask).not.toHaveBeenCalled();
  });
});
