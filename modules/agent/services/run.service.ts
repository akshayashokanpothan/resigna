import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { RunRepository } from '../repositories/run.repository';
import type {
  ReviewData,
  ReviewDecision,
  ReviewKind,
  RunAction,
  RunOptions,
  RunPlan,
} from '../types/run.types';

let _repo: RunRepository | null = null;

export function runRepository(): RunRepository {
  if (!_repo) _repo = new RunRepository(createBrowserSupabaseClient());
  return _repo;
}

/** Calls the run API; a refusal arrives as an Error with words a person can read. */
async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api/agent/${path}`, {
    method,
    ...(body
      ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) {
    throw new Error(data?.error ?? 'Resigna could not be reached. Check your connection.');
  }
  return data;
}

export const runApi = {
  plan: (projectId: string, studyId: string) =>
    call<RunPlan>(`plan?project=${projectId}&study=${studyId}`),
  start: (input: { projectId: string; studyId: string } & Pick<RunOptions, 'chorus' | 'tickets'>) =>
    call<{ runId: string }>('runs', 'POST', input),
  change: (runId: string, action: RunAction) =>
    call<{ ok: true }>(`runs/${runId}`, 'PATCH', { action }),
  advance: (runId: string) =>
    call<{ state: 'continue' | 'busy' | 'waiting' | 'ended' }>(`runs/${runId}/advance`, 'POST'),
  review: (runId: string, step: ReviewKind) =>
    call<ReviewData>(`runs/${runId}/review?step=${step}`),
  answerClaim: (runId: string, answer: { insightId: string; use: boolean }) =>
    call<{ ok: true }>(`runs/${runId}/claims`, 'POST', answer),
  decide: (runId: string, decision: ReviewDecision) =>
    call<{ ok: true }>(`runs/${runId}/review`, 'POST', decision),
};
