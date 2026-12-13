import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod/v4';
import { betaEngineOf } from '../beta-engine';
import type { AITask } from '../types';
import { OpenAICompatibleProvider, SARVAM_PRESET } from './openai-compatible.provider';

const task = {
  id: 'demo@1',
  version: 1,
  tier: 'fast',
  system: 'sys',
  input: z.object({}),
  output: z.object({ a: z.string() }),
  evidenceIds: () => [],
  buildPrompt: () => 'prompt',
} as unknown as AITask<object, { a: string }>;

const reply = (content: string, status = 200) =>
  vi.fn(async () =>
    Response.json(
      {
        model: 'sarvam-105b',
        choices: [{ finish_reason: 'stop', message: { content } }],
        usage: { prompt_tokens: 1000, completion_tokens: 200 },
      },
      { status },
    ),
  ) as unknown as typeof fetch;

describe('OpenAICompatibleProvider (Sarvam)', () => {
  it('sends the key header, turns reasoning off and prices the run', async () => {
    const fetch = reply('```json\n{"a":"x"}\n```');
    const p = new OpenAICompatibleProvider(SARVAM_PRESET, 'k', { fetch });
    const out = await p.runTask(task, {});
    expect(out.output).toEqual({ a: 'x' });
    expect(out.usage.costUsd).toBeGreaterThan(0);
    const [url, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe('https://api.sarvam.ai/v2/chat/completions');
    expect((init.headers as Record<string, string>)['api-subscription-key']).toBe('k');
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe('sarvam-105b');
    expect(body.reasoning_effort).toBeNull();
  });

  it('uses a model override and shows the validator error on repair', async () => {
    const fetch = reply('{"a":"y"}');
    const p = new OpenAICompatibleProvider(SARVAM_PRESET, 'k', {
      fetch,
      models: { fast: 'deepseekv4.1-flash-1017' },
    });
    await p.runTask(task, {}, { previous: { b: 1 }, error: 'a required' });
    const init = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![1] as RequestInit;
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe('deepseekv4.1-flash-1017');
    expect(body.messages.at(-1).content).toContain('a required');
  });

  it('explains a bad key and non-JSON replies', async () => {
    const bad = new OpenAICompatibleProvider(SARVAM_PRESET, 'k', { fetch: reply('x', 403) });
    await expect(bad.runTask(task, {})).rejects.toThrow(/refused the API key/);
    const nonJson = new OpenAICompatibleProvider(SARVAM_PRESET, 'k', {
      fetch: reply('no json here'),
    });
    await expect(nonJson.runTask(task, {})).rejects.toThrow(/not JSON/);
  });
});

describe('betaEngineOf', () => {
  it('needs the key and is off on production', () => {
    expect(betaEngineOf({ AI_PROVIDER: 'sarvam' })).toBeNull();
    expect(betaEngineOf({ AI_PROVIDER: 'sarvam', SARVAM_API_KEY: 'k' })).toBe('sarvam');
    expect(
      betaEngineOf({ AI_PROVIDER: 'sarvam', SARVAM_API_KEY: 'k', VERCEL_ENV: 'production' }),
    ).toBeNull();
    expect(betaEngineOf({ AI_PROVIDER: 'ollama', SARVAM_API_KEY: 'k' })).toBeNull();
    expect(betaEngineOf({ AI_PROVIDER: 'claude' })).toBeNull();
    expect(betaEngineOf({ AI_PROVIDER: 'claude', ANTHROPIC_API_KEY: 'k' })).toBe('claude');
    expect(
      betaEngineOf({ AI_PROVIDER: 'claude', ANTHROPIC_API_KEY: 'k', VERCEL_ENV: 'production' }),
    ).toBeNull();
  });
});
