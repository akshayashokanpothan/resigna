import { describe, expect, it } from 'vitest';
import { FakeAIProvider } from '../providers/fake.provider';
import {
  analyzeSourceV1,
  extractObservationsV1,
  extractObservationsV2,
  suggestThemesV1,
} from '../tasks';
import { DEFAULT_AI_SETTINGS } from '../types';
import { AIRunError, runTaskPipeline, type AIRunRecorder } from './pipeline';

const E1 = '11111111-1111-4111-8111-111111111111';
const E2 = '22222222-2222-4222-8222-222222222222';
const OTHER = '33333333-3333-4333-8333-333333333333';

const input = {
  studyGoal: 'Understand booking',
  researchQuestions: ['Where do patients get stuck?'],
  evidence: [
    { id: E1, participant: 'P04', text: 'I called the hospital again.' },
    { id: E2, participant: 'P07', text: 'I waited for a text.' },
  ],
};

function setup(opts: { enabled?: boolean; spend?: number; eligible?: string[]; output?: unknown }) {
  const runs: { id: string; finished?: unknown; evidenceIds: string[] }[] = [];
  const recorder: AIRunRecorder = {
    async start(run) {
      const id = `run-${runs.length + 1}`;
      runs.push({ id, evidenceIds: run.evidenceIds });
      return id;
    },
    async finish(runId, result) {
      runs.find((r) => r.id === runId)!.finished = result;
    },
  };
  const provider = new FakeAIProvider(
    () =>
      opts.output ?? {
        observations: [
          {
            kind: 'behaviour',
            content: 'Patients re-check bookings',
            rationale: 'Both call or wait',
            evidenceIds: [E1, E2],
          },
        ],
      },
    0.002,
  );
  const run = () =>
    runTaskPipeline({
      task: extractObservationsV1,
      input,
      provider,
      recorder,
      guards: {
        settings: async () => ({
          workspaceId: 'w',
          ...DEFAULT_AI_SETTINGS,
          aiEnabled: opts.enabled ?? true,
        }),
        spend: async () => opts.spend ?? 0,
        eligibleEvidenceIds: async () => new Set(opts.eligible ?? [E1, E2]),
      },
    });
  return { run, runs, provider };
}

async function codeOf(p: Promise<unknown>) {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof AIRunError ? e.code : 'other';
  }
}

describe('AI run pipeline', () => {
  it('records the run and returns validated output', async () => {
    const { run, runs, provider } = setup({});
    const result = await run();
    expect(result.output.observations).toHaveLength(1);
    expect(runs[0]!.evidenceIds).toEqual([E1, E2]);
    expect(runs[0]!.finished).toMatchObject({ status: 'succeeded', usage: { costUsd: 0.002 } });
    expect(provider.calls[0]!.prompt).toContain(`[${E1}] P04: I called the hospital again.`);
  });

  it('does nothing when AI is off or over the cap', async () => {
    const off = setup({ enabled: false });
    expect(await codeOf(off.run())).toBe('ai_disabled');
    const capped = setup({ spend: 5 });
    expect(await codeOf(capped.run())).toBe('cap_reached');
    expect(off.provider.calls).toHaveLength(0);
    expect(capped.runs).toHaveLength(0);
  });

  it('lets a free engine run past the cap, since it costs nothing', async () => {
    const capped = setup({ spend: 5 });
    Object.assign(capped.provider, { free: true });
    expect(await codeOf(capped.run())).toBe('ok');
  });

  it('refuses evidence the consent filter excludes, before calling the provider', async () => {
    const { run, provider, runs } = setup({ eligible: [E1] });
    expect(await codeOf(run())).toBe('ineligible_evidence');
    expect(provider.calls).toHaveLength(0);
    expect(runs).toHaveLength(0);
  });

  it('fails the run when output breaks the schema or cites unknown evidence', async () => {
    const bad = setup({ output: { observations: [{ kind: 'nope' }] } });
    expect(await codeOf(bad.run())).toBe('invalid_output');
    expect(bad.runs[0]!.finished).toMatchObject({ status: 'failed' });

    const invented = setup({
      output: {
        observations: [{ kind: 'need', content: 'x', rationale: 'y', evidenceIds: [OTHER] }],
      },
    });
    expect(await codeOf(invented.run())).toBe('uncited_evidence');
    expect(invented.runs[0]!.finished).toMatchObject({ status: 'failed' });
  });

  it('records the run as failed when the provider never answers in time', async () => {
    let finished: unknown;
    const recorder: AIRunRecorder = {
      start: async () => 'run-1',
      finish: async (_id, result) => {
        finished = result;
      },
    };
    const never = {
      id: 'fake',
      name: 'Never',
      free: true,
      runTask: () => new Promise<never>(() => undefined),
    } as unknown as FakeAIProvider;
    const code = await codeOf(
      runTaskPipeline({
        task: extractObservationsV1,
        input,
        provider: never,
        recorder,
        deadlineMs: 20,
        guards: {
          settings: async () => ({ workspaceId: 'w', ...DEFAULT_AI_SETTINGS, aiEnabled: true }),
          spend: async () => 0,
          eligibleEvidenceIds: async () => new Set([E1, E2]),
        },
      }),
    );
    expect(code).toBe('provider_failed');
    expect(finished).toMatchObject({ status: 'failed', error: expect.stringMatching(/too long/) });
  });
});

describe('runTaskPipeline with source segments', () => {
  const SEG1 = '44444444-4444-4444-8444-444444444444';
  const SEG2 = '55555555-5555-4555-8555-555555555555';
  const segInput = {
    studyGoal: null,
    researchQuestions: [],
    sourceType: 'interview_transcript',
    segments: [
      { id: SEG1, speaker: 'Mod', isResearcher: true, participant: null, text: 'How do you book?' },
      { id: SEG2, speaker: 'P04', isResearcher: false, participant: 'P04', text: 'P04: I call.' },
    ],
  };
  const recorder: AIRunRecorder = { start: async () => 'run-1', finish: async () => undefined };
  const guards = (eligible: string[]) => ({
    settings: async () => ({ workspaceId: 'w', ...DEFAULT_AI_SETTINGS, aiEnabled: true }),
    spend: async () => 0,
    eligibleEvidenceIds: async () => new Set<string>(),
    eligibleSegmentIds: async () => new Set(eligible),
  });

  it('refuses segments the consent filter excludes', async () => {
    const provider = new FakeAIProvider(() => ({ quotes: [], personalData: [] }));
    await expect(
      runTaskPipeline({
        task: analyzeSourceV1,
        input: segInput,
        provider,
        recorder,
        guards: guards([SEG1]),
      }),
    ).rejects.toMatchObject({ code: 'ineligible_evidence' });
    expect(provider.calls).toHaveLength(0);
  });

  it('shows segments as S refs and resolves the refs it cites', async () => {
    const provider = new FakeAIProvider(() => ({
      quotes: [
        { segment: 'S2', quote: 'I call.', why: 'Books by phone' },
        { segment: 'S9', quote: 'Made up', why: 'No such segment' },
      ],
      personalData: [],
    }));
    const result = await runTaskPipeline({
      task: analyzeSourceV1,
      input: segInput,
      provider,
      recorder,
      guards: guards([SEG1, SEG2]),
    });
    expect(provider.calls[0]!.prompt).toContain('[S1] (RESEARCHER) How do you book?');
    expect(provider.calls[0]!.prompt).toContain('[S2] (P04) P04: I call.');
    expect(analyzeSourceV1.citedSegmentIds!(result.output, segInput)).toEqual([SEG2]);
  });

  describe('empty or placeholder replies from a weaker engine', () => {
    const run = (replies: unknown[]) => {
      let call = 0;
      const repairs: unknown[] = [];
      const provider = new FakeAIProvider(() => replies[Math.min(call++, replies.length - 1)]);
      Object.assign(provider, { repairs: true });
      const original = provider.runTask.bind(provider);
      provider.runTask = (async (task: never, inp: never, repair?: { empty?: boolean }) => {
        repairs.push(repair);
        return original(task, inp);
      }) as typeof provider.runTask;
      const recorder: AIRunRecorder = { start: async () => 'r', finish: async () => undefined };
      return {
        repairs,
        result: runTaskPipeline({
          task: extractObservationsV2,
          input: { ...input, existing: [] },
          provider,
          recorder,
          guards: {
            settings: async () => ({ workspaceId: 'w', ...DEFAULT_AI_SETTINGS, aiEnabled: true }),
            spend: async () => 0,
            eligibleEvidenceIds: async () => new Set([E1, E2]),
          },
        }),
      };
    };
    const good = {
      observations: [
        {
          kind: 'behaviour',
          content: 'Patients call the hospital to check a booking.',
          why: 'Both described re-checking.',
          evidence: ['E1'],
        },
      ],
    };

    it('asks again once when the first reply lists nothing', async () => {
      const { result, repairs } = run([{ observations: [] }, good]);
      expect((await result).output.observations).toHaveLength(1);
      expect(repairs[1]).toMatchObject({ empty: true });
    });

    it('accepts an empty list when the second look also finds nothing', async () => {
      const { result } = run([{ observations: [] }, { observations: [] }]);
      expect((await result).output.observations).toHaveLength(0);
    });

    it('rejects "..." placeholders and retries instead of saving them', async () => {
      const junk = {
        observations: [{ kind: 'other', content: '...', why: '...', evidence: ['E1'] }],
      };
      const { result, repairs } = run([junk, good]);
      expect((await result).output.observations[0]!.content).toMatch(/Patients call/);
      expect(repairs).toHaveLength(2);
    });

    it('refuses "..." as a theme name, asks again, and never saves it', async () => {
      const themes = (name: string) => ({
        themes: [{ name, why: 'Both are about booking.', observations: ['O1', 'O2'] }],
        additions: [],
      });
      const runThemes = (replies: unknown[]) => {
        let call = 0;
        const provider = new FakeAIProvider(() => replies[Math.min(call++, replies.length - 1)]);
        Object.assign(provider, { repairs: true });
        return runTaskPipeline({
          task: suggestThemesV1,
          input: {
            studyGoal: null,
            researchQuestions: [],
            existingThemes: [],
            themes: [],
            observations: [E1, E2].map((id) => ({
              id,
              kind: null,
              text: 'Patients call again.',
              tags: [],
              participants: [],
              evidence: [{ id, text: 'I called again.' }],
            })),
          },
          provider,
          recorder: { start: async () => 'r', finish: async () => undefined },
          guards: {
            settings: async () => ({ workspaceId: 'w', ...DEFAULT_AI_SETTINGS, aiEnabled: true }),
            spend: async () => 0,
            eligibleEvidenceIds: async () => new Set([E1, E2]),
          },
        });
      };
      const fixed = await runThemes([themes('...'), themes('Fees')]);
      expect(fixed.output.themes[0]!.name).toBe('Fees');
      expect(await codeOf(runThemes([themes('…')]))).toBe('invalid_output');
    });
  });
});
