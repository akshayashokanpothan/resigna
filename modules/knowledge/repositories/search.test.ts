import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { SupabaseKnowledgeRepository } from './supabase-knowledge.repository';

function repoReturning(data: unknown, error: unknown = null) {
  const rpc = vi.fn().mockResolvedValue({ data, error });
  const repo = new SupabaseKnowledgeRepository({ rpc } as unknown as SupabaseClient);
  return { repo, rpc };
}

describe('search (knowledge search, Phase 5d)', () => {
  it('groups rows by kind and maps the shared columns per kind', async () => {
    const { repo, rpc } = repoReturning([
      {
        kind: 'theme',
        id: 't1',
        project_id: 'p1',
        source_id: null,
        title: 'Booking confirmation',
        snippet: null,
        detail: '3',
        status: 'accepted',
      },
      {
        kind: 'insight',
        id: 'i1',
        project_id: 'p1',
        source_id: null,
        title: 'Patients call again',
        snippet: 'Why',
        detail: 'high',
        status: 'draft',
      },
      {
        kind: 'quote',
        id: 'e1',
        project_id: 'p1',
        source_id: 's1',
        title: 'I called again.',
        snippet: 'Interview 1',
        detail: 'P01',
        status: 'accepted',
      },
    ]);

    const results = await repo.search('w1', 'booking');

    expect(rpc).toHaveBeenCalledWith('search_knowledge', {
      p_workspace_id: 'w1',
      p_term: 'booking',
    });
    expect(results.themes).toEqual([
      {
        kind: 'theme',
        id: 't1',
        projectId: 'p1',
        name: 'Booking confirmation',
        description: null,
        observationCount: 3,
      },
    ]);
    expect(results.insights).toEqual([
      {
        kind: 'insight',
        id: 'i1',
        projectId: 'p1',
        statement: 'Patients call again',
        description: 'Why',
        confidence: 'high',
        status: 'draft',
      },
    ]);
    expect(results.quotes).toEqual([
      {
        kind: 'quote',
        id: 'e1',
        projectId: 'p1',
        sourceId: 's1',
        text: 'I called again.',
        sourceTitle: 'Interview 1',
        speaker: 'P01',
      },
    ]);
  });

  it('throws a search error when the database call fails', async () => {
    const { repo } = repoReturning(null, { message: 'boom' });
    await expect(repo.search('w1', 'booking')).rejects.toMatchObject({ code: 'SEARCH_FAILED' });
  });
});
