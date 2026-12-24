import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

vi.mock('server-only', () => ({}));
vi.mock('@/config/env', () => ({ env: {} }));

/** A client that answers each table with fixed rows and records what is written. */
function fakeClient(answers: Record<string, unknown[]>, editor = true, claimed = true) {
  const writes: { table: string; fields: Record<string, unknown> }[] = [];
  const from = (table: string) => {
    const query: Record<string, unknown> = {
      then: (resolve: (v: unknown) => unknown) =>
        resolve({ data: answers[table] ?? [], error: null }),
      update: (fields: Record<string, unknown>) => {
        writes.push({ table, fields });
        return query;
      },
      insert: (fields: Record<string, unknown>) => {
        writes.push({ table, fields });
        return query;
      },
    };
    for (const method of ['select', 'eq', 'in', 'order', 'limit']) query[method] = () => query;
    return query;
  };
  const rpc = async (name: string) => ({
    data: name === 'is_project_editor' ? editor : claimed,
    error: null,
  });
  return { client: { from, rpc } as unknown as SupabaseClient, writes };
}

const agent = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./db.server', async (original) => ({
  ...(await original<typeof import('./db.server')>()),
  agentClient: () => agent.client,
}));
const reads = vi.hoisted(() => ({ runSuggestions: vi.fn() }));
vi.mock('@/modules/ai/server/suggestions.server', () => reads);

import { advanceRun } from './run.server';

const RUN = {
  id: 'r1',
  project_id: 'p1',
  study_id: 's1',
  status: 'working',
  started_by: 'u1',
  spend_limit_usd: 0.6,
  findings_page_id: null,
  summary: {},
};
const READING = [
  { position: 1, kind: 'access', status: 'done', work: {} },
  {
    position: 2,
    kind: 'read',
    status: 'running',
    work: { queue: [{ sourceId: 'x', title: 'Interview 1', stage: 'evidence' }] },
  },
];
const go = (record: SupabaseClient) => advanceRun({ runId: 'r1', starter: 'u1', record });

describe('advanceRun', () => {
  beforeEach(() => reads.runSuggestions.mockReset());

  it('stops when the person who started it can no longer edit the project', async () => {
    agent.client = fakeClient({ agent_runs: [RUN], agent_run_steps: READING }, false).client;
    const record = fakeClient({});
    expect(await go(record.client)).toBe('ended');
    expect(record.writes[0]!.fields).toMatchObject({ status: 'stopped' });
    expect(reads.runSuggestions).not.toHaveBeenCalled();
  });

  it('does nothing while paused, or while another worker has it', async () => {
    const steps = { agent_run_steps: READING };
    agent.client = fakeClient({ agent_runs: [{ ...RUN, status: 'paused' }], ...steps }).client;
    expect(await go(fakeClient({}).client)).toBe('waiting');
    agent.client = fakeClient({ agent_runs: [RUN], ...steps }, true, false).client;
    expect(await go(fakeClient({}).client)).toBe('busy');
    expect(reads.runSuggestions).not.toHaveBeenCalled();
  });

  it('pauses before the next paid call once the limit is spent', async () => {
    const fake = fakeClient({
      agent_runs: [RUN],
      agent_run_steps: READING,
      ai_runs: [{ cost_usd: 0.4 }, { cost_usd: '0.2' }],
    });
    agent.client = fake.client;
    expect(await go(fakeClient({}).client)).toBe('waiting');
    expect(fake.writes.map((w) => w.fields)).toContainEqual({
      status: 'paused',
      pause_reason: 'limit',
    });
    expect(reads.runSuggestions).not.toHaveBeenCalled();
  });

  it('needs no money for the closing check once a person chose to finish with rules', async () => {
    const checking = [{ position: 1, kind: 'check', status: 'todo', work: {} }];
    const spent = { agent_run_steps: checking, ai_runs: [{ cost_usd: 0.6 }] };
    const run = (options: object) => ({ agent_runs: [{ ...RUN, options }], ...spent });
    const paused = fakeClient(run({ claims: true }));
    agent.client = paused.client;
    expect(await go(fakeClient({}).client)).toBe('waiting');
    agent.client = fakeClient(run({ claims: true, frugal: true })).client;
    expect(await go(fakeClient({}).client)).toBe('continue');
  });

  it('skips an interview that left the study since the plan', async () => {
    const fake = fakeClient({ agent_runs: [RUN], agent_run_steps: READING, research_sources: [] });
    agent.client = fake.client;
    expect(await go(fakeClient({}).client)).toBe('continue');
    expect(reads.runSuggestions).not.toHaveBeenCalled();
  });
});
