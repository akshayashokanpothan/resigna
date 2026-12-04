import { describe, expect, it, vi } from 'vitest';
import { analyzeSourceV1 } from '../tasks';
import { testEngineOf } from '../test-engine';
import { OllamaProvider } from './ollama.provider';

vi.mock('server-only', () => ({}));

const input = {
  studyGoal: null,
  researchQuestions: [],
  sourceType: 'interview_transcript',
  segments: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      speaker: 'P01',
      isResearcher: false,
      participant: 'P01',
      text: 'I change dates by hand.',
    },
  ],
};

describe('OllamaProvider', () => {
  it('calls the local server without a key and costs nothing', async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            model: 'gemma4:26b',
            choices: [
              { finish_reason: 'stop', message: { content: '{"quotes":[],"personalData":[]}' } },
            ],
          }),
        ),
    );
    const p = new OllamaProvider({ fetch: fetchMock, baseUrl: 'http://localhost:1234/v1/' });
    const r = await p.runTask(analyzeSourceV1, input);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://localhost:1234/v1/chat/completions');
    expect((init!.headers as Record<string, string>).Authorization).toBeUndefined();
    expect(r.usage.costUsd).toBe(0);
    expect(JSON.parse(String(init!.body)).response_format.type).toBe('json_schema');
  });

  it('says how to fix a missing model', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{}', { status: 404 }));
    await expect(
      new OllamaProvider({ fetch: fetchMock }).runTask(analyzeSourceV1, input),
    ).rejects.toThrow(/ollama pull gemma4:26b/);
  });
});

describe('Ollama access headers', () => {
  it('sends the Cloudflare Access token when set', async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            choices: [
              { finish_reason: 'stop', message: { content: '{"quotes":[],"personalData":[]}' } },
            ],
          }),
        ),
    );
    await new OllamaProvider({
      fetch: fetchMock,
      access: { clientId: 'id', clientSecret: 'secret' },
    }).runTask(analyzeSourceV1, input);
    const headers = fetchMock.mock.calls[0]![1]!.headers as Record<string, string>;
    expect(headers['CF-Access-Client-Id']).toBe('id');
    expect(headers['CF-Access-Client-Secret']).toBe('secret');
  });
});

describe('testEngineOf ollama', () => {
  it('is on locally, and on Vercel only on Preview through a guarded tunnel', () => {
    expect(testEngineOf({ AI_PROVIDER: 'ollama' })).toBe('ollama');
    expect(testEngineOf({ AI_PROVIDER: 'ollama', VERCEL: '1', VERCEL_ENV: 'preview' })).toBeNull();
    const tunnel = {
      AI_PROVIDER: 'ollama',
      VERCEL: '1',
      OLLAMA_BASE_URL: 'https://ollama.example.com/v1',
      OLLAMA_ACCESS_CLIENT_ID: 'id',
      OLLAMA_ACCESS_CLIENT_SECRET: 'secret',
    };
    expect(testEngineOf({ ...tunnel, VERCEL_ENV: 'preview' })).toBe('ollama');
    expect(
      testEngineOf({ ...tunnel, VERCEL_ENV: 'preview', OLLAMA_ACCESS_CLIENT_ID: '' }),
    ).toBeNull();
    expect(
      testEngineOf({ ...tunnel, VERCEL_ENV: 'preview', OLLAMA_BASE_URL: 'http://x/v1' }),
    ).toBeNull();
    expect(testEngineOf({ ...tunnel, VERCEL_ENV: 'production' })).toBeNull();
    expect(testEngineOf({ AI_PROVIDER: 'ollama', VERCEL_ENV: 'production' })).toBeNull();
  });
});
