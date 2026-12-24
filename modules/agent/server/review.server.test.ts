import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

vi.mock('server-only', () => ({}));
vi.mock('@/config/env', () => ({ env: { NEXT_PUBLIC_APP_URL: 'https://app.test' } }));
const linear = vi.hoisted(() => ({ createIssue: vi.fn() }));
vi.mock('@/modules/actions/server/linear.server', () => ({
  ...linear,
  LinearAccessError: class extends Error {},
}));

import { loadReview, submitReview } from './review.server';
import type { TicketReviewData } from '../types/run.types';

const insight = (id: string, consent = 'granted') => ({
  id,
  project_id: 'p1',
  statement: `Statement ${id}`,
  confidence: 'high',
  confidence_basis: null,
  evidence_links: [
    {
      stance: 'supports',
      validation_status: 'accepted',
      evidence: {
        content: `Words of ${id}`,
        validation_status: 'accepted',
        participants: { consent_status: consent },
        research_sources: { title: 'Interview', is_sensitive: false, participants: null },
      },
    },
  ],
});
const PAGE = {
  findings_pages: {
    draft_blocks: ['a', 'b', 'c'].map((ref) => ({ id: ref, kind: 'insight', ref })),
  },
};

/** Three insights on the page; `c` already has a ticket and `b` rests on limited consent. */
function client() {
  const writes: { table: string; op: string; fields: Record<string, unknown> }[] = [];
  const from = (table: string) => {
    let data: unknown =
      {
        agent_runs: [PAGE],
        insights: [insight('a'), insight('b', 'limited'), insight('c')],
        insight_tickets: [{ insight_id: 'c' }],
        agent_run_steps: [{ position: 9 }],
      }[table] ?? [];
    const query: Record<string, unknown> = {
      then: (resolve: (v: unknown) => unknown) => resolve({ data, error: null }),
    };
    for (const m of ['select', 'eq', 'in', 'order', 'limit']) query[m] = () => query;
    query['single'] = () => query;
    for (const op of ['update', 'insert']) {
      query[op] = (fields: Record<string, unknown>) => {
        writes.push({ table, op, fields });
        if (op === 'insert') data = { id: `row-${String(fields['insight_id'])}` };
        return query;
      };
    }
    return query;
  };
  return { supabase: { from } as unknown as SupabaseClient, writes };
}

const RUN = { id: 'r1', projectId: 'p1', studyId: 's1', status: 'waiting', summary: {} };
const offered = async (supabase: SupabaseClient) =>
  ((await loadReview(supabase, RUN, 'review_tickets')) as TicketReviewData).tickets;
const send = (
  supabase: SupabaseClient,
  tickets: { insightId: string; title: string; body: string }[],
) =>
  submitReview(supabase, 'u1', RUN, {
    kind: 'review_tickets',
    teamId: 't1',
    includeQuotes: false,
    tickets,
  });

describe('the stop for Linear tickets', () => {
  beforeEach(() => {
    linear.createIssue.mockReset();
    linear.createIssue.mockResolvedValue({ externalId: 'x', identifier: 'CHK-1', url: 'u' });
  });

  it('offers insights without a ticket, and quotes only with full consent', async () => {
    const tickets = await offered(client().supabase);
    expect(tickets.map((t) => t.insightId)).toEqual(['a', 'b']);
    expect(tickets[0]!.plain.body).not.toContain('Words of a');
    expect(tickets[0]!.withQuotes!.body).toContain('Words of a');
    expect(tickets[1]!.withQuotes).toBeNull();
  });

  it('sends exactly the text the person saw', async () => {
    const { supabase, writes } = client();
    const [first] = await offered(supabase);
    await send(supabase, [{ insightId: 'a', ...first!.plain }]);
    expect(linear.createIssue).toHaveBeenCalledExactlyOnceWith(supabase, {
      teamId: 't1',
      title: first!.plain.title,
      description: first!.plain.body,
    });
    expect(writes.at(-1)!.fields).toMatchObject({
      status: 'working',
      summary: { ticketIds: ['row-a'], leftTickets: 1 },
    });
  });

  it('sends nothing when the text is not what would go out now', async () => {
    const { supabase, writes } = client();
    const [first] = await offered(supabase);
    await expect(
      send(supabase, [{ insightId: 'a', ...first!.plain, body: 'Something else' }]),
    ).rejects.toMatchObject({ status: 409 });
    expect(linear.createIssue).not.toHaveBeenCalled();
    expect(writes.at(-1)).toMatchObject({
      table: 'agent_run_steps',
      fields: { status: 'waiting' },
    });
  });

  it('keeps the tickets already made when Linear stops half way', async () => {
    const { supabase, writes } = client();
    const [a, b] = await offered(supabase);
    linear.createIssue
      .mockResolvedValueOnce({ externalId: 'x', identifier: 'CHK-1', url: 'u' })
      .mockRejectedValueOnce(new Error('down'));
    await expect(
      send(supabase, [
        { insightId: 'a', ...a!.plain },
        { insightId: 'b', ...b!.plain },
      ]),
    ).rejects.toThrow(/^1 of 2 tickets created\./);
    expect(writes.map((w) => w.fields)).toContainEqual({ summary: { ticketIds: ['row-a'] } });
    expect(writes.at(-1)!.fields).toEqual({ status: 'waiting' });
  });

  it('can be skipped', async () => {
    const { supabase, writes } = client();
    await send(supabase, []);
    expect(linear.createIssue).not.toHaveBeenCalled();
    expect(writes.map((w) => w.fields)).toContainEqual(
      expect.objectContaining({ title: 'Skipped Linear tickets' }),
    );
  });
});
