import { describe, expect, it } from 'vitest';
import { FakeAIProvider } from '../providers/fake.provider';
import { extractObservationsV1 } from '../tasks';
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
});
