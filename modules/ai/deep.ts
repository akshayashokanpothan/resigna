import type { AITask, WorkspacePlan } from './types';

/**
 * Deeper thinking ("Chorus"): tasks that need more than the usual thinking can run on a
 * stronger model, a limited number of times a month. Pure helpers, shared by the server and
 * the Usage page. The per-seat numbers are placeholders until real run costs are measured on
 * Beta (decided 13 Dec 2026: Pro gets a small quota, Atlas a much larger one).
 */

/** Deep runs per paid seat per month. Free has none. */
export const DEEP_RUNS_PER_SEAT: Record<'pro' | 'atlas', number> = { pro: 10, atlas: 60 };

/** Tasks whose tier is "deep" (artifact, insight and persona drafts) are the ones that need it. */
export function isHeavyTask(task: Pick<AITask<unknown, unknown>, 'tier'>): boolean {
  return task.tier === 'deep';
}

/** Deep runs the plan includes this month, or null when it has none (Free). */
export function deepRunsLimit(
  effectivePlan: 'free' | 'pro' | 'atlas' | string,
  seats: number,
): number | null {
  if (effectivePlan !== 'pro' && effectivePlan !== 'atlas') return null;
  return Math.max(1, seats) * DEEP_RUNS_PER_SEAT[effectivePlan];
}

export function deepRunsLeft(limit: number | null, used: number): number {
  return limit === null ? 0 : Math.max(0, limit - used);
}

/** Models that count as a deep (Chorus) run. */
export const isChorusModel = (model: string) => model.startsWith('claude-');

export type { WorkspacePlan };
