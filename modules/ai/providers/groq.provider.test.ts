import { describe, expect, it, vi } from 'vitest';
import { analyzeSourceV1 } from '../tasks';
import { testEngineOf } from '../test-engine';
import { GroqProvider, GROQ_DEFAULT_BACKUP, TokenPacer } from './groq.provider';

vi.mock('server-only', () => ({}));

const S1 = '11111111-1111-4111-8111-111111111111';
const input = {
  studyGoal: 'Understand invoicing',
  researchQuestions: [],
  sourceType: 'interview_transcript',
  segments: [
    {
      id: S1,
      speaker: 'P01',
      isResearcher: false,
      participant: 'P01',
      text: 'I change dates by hand.',
    },
  ],
};
const ok = (content: string, status = 200, headers: Record<string, string> = {}) =>
  new Response(
    status >= 400
      ? JSON.stringify({ error: { message: 'nope' } })
      : JSON.stringify({
          model: 'openai/gpt-oss-120b',
          choices: [{ finish_reason: 'stop', message: { content } }],
          usage: { prompt_tokens: 500, completion_tokens: 50, total_tokens: 550 },
        }),
    { status, headers },
  );
const sleep = async () => {};

describe('GroqProvider', () => {
  it('calls Groq with json mode, costs nothing and asks for small batches', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => ok('{"quotes":[],"personalData":[]}'));
    const p = new GroqProvider('k', { fetch: fetchMock, sleep });
    const r = await p.runTask(analyzeSourceV1, input);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    const body = JSON.parse(String(init!.body));
    expect(body.model).toBe('openai/gpt-oss-120b');
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.reasoning_effort).toBe('low');
    expect(r.usage.costUsd).toBe(0);
    expect(p.free).toBe(true);
    expect(p.maxInputChars).toBeLessThan(15_000);
  });

  it('retries a 429 after retry-after, then falls back to the backup model', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(ok('', 429, { 'retry-after': '2' }))
      .mockResolvedValueOnce(ok('', 429))
      .mockResolvedValueOnce(ok('{"quotes":[],"personalData":[]}'));
    const p = new GroqProvider('k', { fetch: fetchMock, sleep });
    await p.runTask(analyzeSourceV1, input);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(JSON.parse(String(fetchMock.mock.calls[2]![1]!.body)).model).toBe(GROQ_DEFAULT_BACKUP);
  });

  it('sends the previous reply and error when repairing', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => ok('{"quotes":[],"personalData":[]}'));
    await new GroqProvider('k', { fetch: fetchMock, sleep }).runTask(analyzeSourceV1, input, {
      previous: { quotes: 1 },
      error: 'quotes: expected array',
    });
    const messages = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)).messages;
    expect(messages.at(-1).content).toContain('quotes: expected array');
  });

  it('paces to the per-minute token limit', () => {
    let now = 0;
    const pacer = new TokenPacer(8000, () => now);
    expect(pacer.waitFor(5000)).toBe(0);
    pacer.record(5000);
    expect(pacer.waitFor(5000)).toBeGreaterThan(59_000);
    now = 61_000;
    expect(pacer.waitFor(5000)).toBe(0);
  });
});

describe('testEngineOf', () => {
  it('picks the engine with a key, and never on production', () => {
    expect(testEngineOf({ AI_PROVIDER: 'groq', GROQ_API_KEY: 'x' })).toBe('groq');
    expect(testEngineOf({ AI_PROVIDER: 'groq' })).toBeNull();
    expect(testEngineOf({ AI_PROVIDER: 'openrouter', OPENROUTER_API_KEY: 'x' })).toBe('openrouter');
    expect(
      testEngineOf({ AI_PROVIDER: 'groq', GROQ_API_KEY: 'x', VERCEL_ENV: 'production' }),
    ).toBeNull();
  });
});
