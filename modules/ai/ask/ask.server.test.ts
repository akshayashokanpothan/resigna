import { describe, expect, it, vi } from 'vitest';
import { runAsk } from '../server/ask.server';

vi.mock('server-only', () => ({}));

/**
 * Consent trap: Ask must read quotes only through ai_eligible_evidence() (the
 * consent filter), never straight from the evidence table, and must never show
 * a quote the filter did not return.
 */
function stubClient(eligible: Record<string, unknown>[]) {
  const reads: string[] = [];
  const rpcs: string[] = [];
  const inserts: Record<string, unknown>[] = [];
  const builder = (table: string) => {
    reads.push(table);
    const b: Record<string, unknown> = {};
    const chain = () => b;
    for (const m of ['select', 'eq', 'is', 'in', 'limit', 'neq']) b[m] = chain;
    b['insert'] = (row: Record<string, unknown>) => {
      inserts.push({ table, ...row });
      return {
        select: () => ({ single: async () => ({ data: { id: `${table}-id` }, error: null }) }),
      };
    };
    b['maybeSingle'] = async () => ({ data: null, error: null });
    b['then'] = (resolve: (v: unknown) => void) => {
      if (table === 'projects') resolve({ data: [{ id: 'p1', workspace_id: 'w1' }], error: null });
      else if (table === 'research_sources')
        resolve({
          data: [
            { id: 's1', title: 'Interview 1' },
            { id: 's2', title: 'Interview 2' },
          ],
          error: null,
        });
      else resolve({ data: [], error: null });
    };
    return b;
  };
  const client = {
    from: builder,
    rpc: (name: string) => {
      rpcs.push(name);
      const data =
        name === 'ai_eligible_evidence'
          ? eligible
          : name === 'workspace_effective_plan'
            ? 'free'
            : null;
      return Promise.resolve({ data, error: null });
    },
  };
  return { client: client as never, reads, rpcs, inserts };
}

const row = (id: string, source: string, content: string) => ({
  evidence_id: id,
  source_id: source,
  study_id: 'st1',
  participant_id: null,
  participant_label: 'P1',
  evidence_type: 'quote',
  content,
  validation_status: 'accepted',
});

const args = {
  userId: 'u1',
  workspaceId: 'w1',
  scope: 'project' as const,
  projectId: 'p1',
  studyId: null,
  question: 'late invoices stress',
  threadId: null,
};

describe('runAsk consent', () => {
  it('reads quotes only through ai_eligible_evidence, never the evidence table', async () => {
    const { client, reads, rpcs } = stubClient([]);
    await runAsk(client, args);
    expect(rpcs).toContain('ai_eligible_evidence');
    expect(reads).not.toContain('evidence');
  });

  it('answers "not enough evidence" with nothing to show when the filter returns nothing', async () => {
    const { client } = stubClient([]);
    const r = await runAsk(client, args);
    expect(r.verdict).toBe('insufficient');
    expect(r.citations).toEqual({});
  });

  it('Basic shows cited results grouped by source, with no written answer, when evidence is enough', async () => {
    const { client, inserts } = stubStore();
    const r = await runAsk(client, args);
    expect(r.verdict).toBe('answered');
    expect(r.engine).toBe('Resigna Basic');
    expect(r.sentences).toBeNull();
    expect(r.counts).toEqual({ quotes: 3, sources: 2 });
    expect(r.groups.map((g) => g.sourceTitle).sort()).toEqual(['Interview 1', 'Interview 2']);
    // Stored: ids only, never quote text.
    const message = inserts.find((i) => i['table'] === 'ask_messages')!;
    expect(JSON.stringify(message)).not.toMatch(/adds stress|every month/);
    expect(message['retrieved_evidence_ids']).toHaveLength(3);
  });

  it('refuses whole-workspace Ask on Resigna Basic', async () => {
    const { client } = stubClient([]);
    await expect(
      runAsk(client, { ...args, scope: 'workspace', projectId: null }),
    ).rejects.toMatchObject({
      code: 'plan_required',
    });
  });
});

function stubStore() {
  return stubClient([
    row('00000000-0000-4000-8000-000000000001', 's1', 'Late invoices are a stress for me.'),
    row('00000000-0000-4000-8000-000000000002', 's1', 'I stress about late invoices every month.'),
    row('00000000-0000-4000-8000-000000000003', 's2', 'Chasing late invoices adds stress.'),
  ]);
}
