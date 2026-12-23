import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  leftOutReason,
  workFor,
  type SourceFacts,
  type SourceWork,
} from '../domain/readable.domain';
import type { LeftOut } from '../types/run.types';
import { rows, RunError, type Row } from './db.server';

export interface StudySources {
  studyTitle: string;
  total: number;
  readable: { id: string; title: string; work: SourceWork }[];
  leftOut: LeftOut[];
}

const count = (r: Row, key: string): number =>
  ((r[key] as { count: number }[] | null)?.[0]?.count as number | undefined) ?? 0;

const person = (p: unknown): { label: string; consent: string } | null => {
  const row = p as Row | null;
  return row ? { label: row['label'] as string, consent: row['consent_status'] as string } : null;
};

/** The study's interviews, sorted into what a run can read, has read, and must leave out. */
export async function studySources(
  supabase: SupabaseClient,
  projectId: string,
  studyId: string,
): Promise<StudySources> {
  const [study] = await rows(
    supabase
      .from('studies')
      .select('title, ai_include_limited_consent, ai_include_sensitive_sources')
      .eq('id', studyId)
      .eq('project_id', projectId),
    'load the study',
  );
  if (!study) throw new RunError('Study not found.', 404);

  const [sources, open, observed] = await Promise.all([
    rows(
      supabase
        .from('research_sources')
        .select(
          'id, title, status, is_sensitive, participants(label, consent_status), source_speakers(is_researcher, participants(label, consent_status)), evidence(count)',
        )
        .eq('study_id', studyId)
        .eq('project_id', projectId)
        .order('created_at')
        .limit(300),
      'load interviews',
    ),
    rows(
      supabase
        .from('research_sources')
        .select('id, evidence(count)')
        .eq('study_id', studyId)
        .eq('project_id', projectId)
        .neq('evidence.validation_status', 'rejected')
        .limit(300),
      'count quotes',
    ),
    rows(
      supabase
        .from('research_sources')
        .select('id, evidence!inner(evidence_links!inner(observation_id))')
        .eq('study_id', studyId)
        .eq('project_id', projectId)
        .not('evidence.evidence_links.observation_id', 'is', null)
        .limit(300),
      'find observations',
    ),
  ]);
  const openQuotes = new Map(open.map((r) => [r['id'] as string, count(r, 'evidence')]));
  const hasObservations = new Set(observed.map((r) => r['id'] as string));
  const rules = {
    includeLimited: !!study['ai_include_limited_consent'],
    includeSensitive: !!study['ai_include_sensitive_sources'],
  };

  const result: StudySources = {
    studyTitle: study['title'] as string,
    total: sources.length,
    readable: [],
    leftOut: [],
  };
  for (const r of sources) {
    const facts: SourceFacts = {
      id: r['id'] as string,
      title: r['title'] as string,
      status: r['status'] as string,
      sensitive: !!r['is_sensitive'],
      participant: person(r['participants']),
      speakers: ((r['source_speakers'] as Row[] | null) ?? []).map((s) => ({
        researcher: !!s['is_researcher'],
        participant: person(s['participants']),
      })),
      quotes: count(r, 'evidence'),
      openQuotes: openQuotes.get(r['id'] as string) ?? 0,
      observed: hasObservations.has(r['id'] as string),
    };
    const reason = leftOutReason(facts, rules);
    if (reason) result.leftOut.push(reason);
    else result.readable.push({ id: facts.id, title: facts.title, work: workFor(facts) });
  }
  return result;
}
