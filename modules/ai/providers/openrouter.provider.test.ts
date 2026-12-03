import { describe, expect, it, vi } from 'vitest';
import { analyzeSourceV1, extractObservationsV2 } from '../tasks';
import { segmentIdOf } from '../tasks/analyze-source.v1';
import { DEFAULT_AI_SETTINGS } from '../types';
import { AIRunError, runTaskPipeline, type AIRunRecorder } from '../server/pipeline';
import { locateQuote } from '../text/locate';
import { isOpenRouterOn } from '../test-engine';
import {
  OPENROUTER_DEFAULT_BACKUP,
  OPENROUTER_DEFAULT_MODELS,
  OPENROUTER_DEFAULT_QUICK,
  OPENROUTER_ANY_FREE,
  OpenRouterProvider,
  parseJson,
} from './openrouter.provider';

vi.mock('server-only', () => ({}));

const S1 = '11111111-1111-4111-8111-111111111111';
const S2 = '22222222-2222-4222-8222-222222222222';
const E1 = '33333333-3333-4333-8333-333333333333';

// Synthetic interview, made up for tests.
const sourceInput = {
  studyGoal: 'Understand how freelancers send invoices',
  researchQuestions: ['Where does invoicing slow down?'],
  sourceType: 'interview_transcript',
  segments: [
    {
      id: S1,
      speaker: 'Interviewer',
      isResearcher: true,
      participant: null,
      text: 'How do you send invoices?',
    },
    {
      id: S2,
      speaker: 'P01',
      isResearcher: false,
      participant: 'P01',
      text: 'I copy last month’s invoice in a spreadsheet and change the dates by hand.',
    },
  ],
};

function reply(content: string, init: { status?: number; finish?: string } = {}) {
  return new Response(
    JSON.stringify(
      init.status && init.status >= 400
        ? { error: { code: init.status, message: 'nope' } }
        : {
            model: 'google/gemma-4-26b-a4b-it:free',
            choices: [{ finish_reason: init.finish ?? 'stop', message: { content } }],
            usage: { prompt_tokens: 120, completion_tokens: 40 },
          },
    ),
    { status: init.status ?? 200, headers: { 'Content-Type': 'application/json' } },
  );
}

function providerReturning(content: string, init?: { status?: number; finish?: string }) {
  const fetchMock = vi.fn<typeof fetch>(async () => reply(content, init));
  const provider = new OpenRouterProvider('test-key', { fetch: fetchMock as typeof fetch });
  return { provider, fetchMock };
}

describe('OpenRouterProvider', () => {
  it('sends the tier model, a backup, the schema and the prompt', async () => {
    const { provider, fetchMock } = providerReturning('{"quotes":[],"personalData":[]}');
    await provider.runTask(analyzeSourceV1, sourceInput);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    const body = JSON.parse(String(init!.body));
    expect(body.model).toBe(OPENROUTER_DEFAULT_MODELS[analyzeSourceV1.tier]);
    expect(provider.candidatesFor('fast')).toEqual([
      OPENROUTER_DEFAULT_MODELS.fast,
      OPENROUTER_DEFAULT_BACKUP,
      ...OPENROUTER_DEFAULT_QUICK,
      OPENROUTER_DEFAULT_MODELS.balanced,
      OPENROUTER_ANY_FREE,
    ]);
    expect(body.reasoning).toEqual({ effort: 'low' });
    expect(body.response_format.type).toBe('json_schema');
    expect(body.response_format.json_schema.schema.properties).toHaveProperty('quotes');
    expect(body.messages[1].content).toContain('change the dates by hand');
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer test-key');
  });

  it('only uses free models by default and costs nothing', async () => {
    for (const m of [
      ...Object.values(OPENROUTER_DEFAULT_MODELS),
      OPENROUTER_DEFAULT_BACKUP,
      ...OPENROUTER_DEFAULT_QUICK,
    ]) {
      expect(m.endsWith(':free')).toBe(true);
    }
    expect(OPENROUTER_ANY_FREE).toBe('openrouter/free');
    const { provider } = providerReturning('{"quotes":[],"personalData":[]}');
    expect(provider.free).toBe(true);
    const result = await provider.runTask(analyzeSourceV1, sourceInput);
    expect(result.usage).toMatchObject({ inputTokens: 120, outputTokens: 40, costUsd: 0 });
    expect(result.model).toBe('google/gemma-4-26b-a4b-it:free');
  });

  it('moves on to the next free model when one is busy, and names each reason', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: 429, message: 'Rate limited', metadata: { raw: 'upstream busy' } },
          }),
          { status: 429 },
        ),
      )
      .mockResolvedValueOnce(reply('{"quotes":[],"personalData":[]}'));
    const provider = new OpenRouterProvider('k', { fetch: fetchMock });
    const result = await provider.runTask(analyzeSourceV1, sourceInput);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]!.body)).model).toBe(
      OPENROUTER_DEFAULT_BACKUP,
    );
    expect(result.usage.costUsd).toBe(0);

    const allBusy = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            error: { code: 429, message: 'Rate limited', metadata: { raw: 'upstream busy' } },
          }),
          { status: 429 },
        ),
    );
    const error = await new OpenRouterProvider('k', { fetch: allBusy })
      .runTask(analyzeSourceV1, sourceInput)
      .catch((e: Error) => e);
    expect(allBusy).toHaveBeenCalledTimes(5);
    expect(String(error)).toMatch(/No free model could answer.*upstream busy/);
  });

  it('stops trying models once the run is out of time, so the run can end as failed', async () => {
    const slow = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('timed out'), { name: 'TimeoutError' })),
          );
        }),
    );
    const error = await new OpenRouterProvider('k', { fetch: slow, budgetMs: 5_050 })
      .runTask(analyzeSourceV1, sourceInput)
      .catch((e: Error) => e);
    expect(slow).toHaveBeenCalledTimes(1);
    expect(String(error)).toMatch(/took too long/);
  }, 10_000);

  it('tries the next model when one replies with something that is not JSON', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(reply('Sure! Here are the quotes you asked for.'))
      .mockResolvedValueOnce(reply('{"quotes":[],"personalData":[]}'));
    const result = await new OpenRouterProvider('k', { fetch: fetchMock }).runTask(
      analyzeSourceV1,
      sourceInput,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.output).toEqual({ quotes: [], personalData: [] });
  });

  it('reads JSON wrapped in code fences or prose', () => {
    expect(parseJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJson('Here you go: {"a":1} hope it helps')).toEqual({ a: 1 });
    expect(parseJson('no json here')).toBeUndefined();
  });

  it('explains rate limits, bad keys and cut-off replies', async () => {
    await expect(
      providerReturning('', { status: 429 }).provider.runTask(analyzeSourceV1, sourceInput),
    ).rejects.toThrow(/No free model could answer/);
    await expect(
      providerReturning('', { status: 401 }).provider.runTask(analyzeSourceV1, sourceInput),
    ).rejects.toThrow(/OPENROUTER_API_KEY/);
    await expect(
      providerReturning('{"quotes":[', { finish: 'length' }).provider.runTask(
        analyzeSourceV1,
        sourceInput,
      ),
    ).rejects.toThrow(/cut off/);
    await expect(
      providerReturning('I cannot help').provider.runTask(analyzeSourceV1, sourceInput),
    ).rejects.toThrow(/not valid JSON/);
  });
});

describe('OpenRouter output still goes through every check', () => {
  function setup(provider: OpenRouterProvider) {
    const finished: unknown[] = [];
    const recorder: AIRunRecorder = {
      start: async () => 'run-1',
      finish: async (_id, r) => void finished.push(r),
    };
    return {
      finished,
      run: <I, O>(task: Parameters<typeof runTaskPipeline<I, O>>[0]['task'], input: I) =>
        runTaskPipeline({
          task,
          input,
          provider,
          recorder,
          guards: {
            settings: async () => ({ workspaceId: 'w', ...DEFAULT_AI_SETTINGS, aiEnabled: true }),
            // Over the cap: a free engine still runs.
            spend: async () => 999,
            eligibleEvidenceIds: async () => new Set([E1]),
            eligibleSegmentIds: async () => new Set([S1, S2]),
          },
        }),
    };
  }

  it('rejects a reply that does not match the task schema', async () => {
    const { run } = setup(providerReturning('{"quotes":"lots"}').provider);
    await expect(run(analyzeSourceV1, sourceInput)).rejects.toMatchObject({
      code: 'invalid_output',
    });
  });

  it('accepts a valid reply, even over the monthly cap, because it is free', async () => {
    const { run } = setup(
      providerReturning(
        JSON.stringify({
          observations: [
            {
              kind: 'pain_point',
              content: 'Invoices are copied by hand',
              why: 'P01 says so',
              evidence: ['E1'],
            },
          ],
        }),
      ).provider,
    );
    const input = {
      studyGoal: null,
      researchQuestions: [],
      existing: [],
      evidence: [{ id: E1, participant: 'P01', text: 'I change the dates by hand.' }],
    };
    const ok = await run(extractObservationsV2, input);
    expect(ok.output.observations).toHaveLength(1);
    expect(ok.usage.costUsd).toBe(0);
  });

  it('an invented quote passes the schema but is not found in the source, so it is dropped', async () => {
    const invented = 'Invoicing takes me three hours every Friday.';
    const { run } = setup(
      providerReturning(
        JSON.stringify({
          quotes: [
            { segment: 'S2', quote: invented, why: 'Shows the time cost' },
            { segment: 'S9', quote: 'A segment that was never sent', why: 'Made up' },
            {
              segment: 'S2',
              quote: 'I copy last month’s invoice in a spreadsheet',
              why: 'Shows the workaround',
            },
          ],
          personalData: [],
        }),
      ).provider,
    );
    const { output } = await run(analyzeSourceV1, sourceInput);
    const segmentText = sourceInput.segments[1]!.text;
    // suggestions.server saves a quote only where locateQuote finds it in the segment.
    expect(locateQuote(segmentText, output.quotes[0]!.quote)).toBeNull();
    // A ref to a segment that wasn't sent resolves to nothing, so that quote is dropped too.
    expect(segmentIdOf(sourceInput, output.quotes[1]!.segment)).toBeNull();
    expect(locateQuote(segmentText, output.quotes[2]!.quote)).not.toBeNull();
  });

  it('records a provider failure as a failed run', async () => {
    const { run, finished } = setup(providerReturning('', { status: 429 }).provider);
    const error = await run(analyzeSourceV1, sourceInput).catch((e) => e);
    expect(error).toBeInstanceOf(AIRunError);
    expect(error.code).toBe('provider_failed');
    expect(finished[0]).toMatchObject({ status: 'failed' });
  });
});

describe('isOpenRouterOn', () => {
  const on = { AI_PROVIDER: 'openrouter', OPENROUTER_API_KEY: 'k' };
  it('needs the switch and a key', () => {
    expect(isOpenRouterOn(on)).toBe(true);
    expect(isOpenRouterOn({ ...on, VERCEL_ENV: 'preview' })).toBe(true);
    expect(isOpenRouterOn({ AI_PROVIDER: 'openrouter' })).toBe(false);
    expect(isOpenRouterOn({ OPENROUTER_API_KEY: 'k' })).toBe(false);
    expect(isOpenRouterOn({ ...on, AI_PROVIDER: 'anthropic' })).toBe(false);
  });
  it('is never on in production', () => {
    expect(isOpenRouterOn({ ...on, VERCEL_ENV: 'production' })).toBe(false);
  });
});
