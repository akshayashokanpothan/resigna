import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadBriefForAi, loadEligibleEvidence, loadEligibleNotes } from './ai.repository';

type Table = Record<string, Record<string, unknown> | null>;

/** Just enough of a Supabase client: rpc rows, and single-row reads by table. */
function fake(rpc: Record<string, unknown[]>, tables: Table): SupabaseClient {
  const chain = (table: string) => {
    const q = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => ({ data: tables[table] ?? null, error: null }),
    };
    return q;
  };
  return {
    rpc: async (name: string) => ({ data: rpc[name] ?? [], error: null }),
    from: (table: string) => chain(table),
  } as unknown as SupabaseClient;
}

const ev = (id: string, content: string) => ({
  evidence_id: id,
  source_id: 's',
  study_id: 'st',
  evidence_type: 'quote',
  content,
});

describe('off-limits topics never reach the AI', () => {
  const tables: Table = {
    project_briefs: { off_limits: ['salary'], research_questions: [], hypotheses: [] },
  };

  it('drops evidence that mentions an off-limits term', async () => {
    const supabase = fake(
      { ai_eligible_evidence: [ev('1', 'I like the app'), ev('2', 'My salary is low')] },
      tables,
    );
    const out = await loadEligibleEvidence(supabase, 'p');
    expect(out.map((e) => e.evidenceId)).toEqual(['1']);
  });

  it('drops researcher notes that mention it', async () => {
    const supabase = fake(
      {
        ai_eligible_notes: [
          { note_id: 'a', content: 'asked about salary' },
          { note_id: 'b', content: 'calm' },
        ],
      },
      tables,
    );
    expect((await loadEligibleNotes(supabase, 'p')).map((n) => n.noteId)).toEqual(['b']);
  });

  it('keeps everything when the project has no brief', async () => {
    const supabase = fake({ ai_eligible_evidence: [ev('1', 'salary')] }, {});
    expect(await loadEligibleEvidence(supabase, 'p')).toHaveLength(1);
  });
});

describe('loadBriefForAi', () => {
  it('is null for an empty brief', async () => {
    const supabase = fake(
      {},
      { project_briefs: { research_questions: [], decision: null, goal: null, hypotheses: [] } },
    );
    expect(await loadBriefForAi(supabase, 'p')).toBeNull();
  });

  it('is null when the study stands on its own', async () => {
    const supabase = fake(
      {},
      {
        project_briefs: {
          research_questions: ['Why?'],
          decision: null,
          goal: null,
          hypotheses: [],
        },
        studies: { brief_mode: 'own' },
      },
    );
    expect(await loadBriefForAi(supabase, 'p', 'st')).toBeNull();
  });

  it('returns the brief for a study that inherits', async () => {
    const supabase = fake(
      {},
      {
        project_briefs: { research_questions: ['Why?'], decision: 'D', goal: null, hypotheses: [] },
        studies: { brief_mode: 'inherit' },
      },
    );
    expect((await loadBriefForAi(supabase, 'p', 'st'))?.questions).toEqual(['Why?']);
  });
});
