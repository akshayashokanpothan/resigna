/** Pure helpers for the Usage page (Settings → Usage). */

export type UsageLevel = 'ok' | 'warn' | 'full';

/** Share of the limit used, 0 to 100 (a missing or zero limit counts as 0). */
export function usagePercent(used: number, limit: number | null): number {
  if (!limit || limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

/** Amber from 80%, red at the limit. */
export function usageLevel(used: number, limit: number | null): UsageLevel {
  if (!limit || limit <= 0) return 'ok';
  if (used >= limit) return 'full';
  return used / limit >= 0.8 ? 'warn' : 'ok';
}

export interface RunRow {
  task: string;
  model: string;
  input_tokens: number | null;
  output_tokens: number | null;
}

export interface RunSummary {
  runs: number;
  tokens: number;
  byTask: { task: string; runs: number; tokens: number }[];
}

/** Totals for this month's succeeded AI runs, busiest task first. */
export function summariseRuns(rows: RunRow[]): RunSummary {
  const byTask = new Map<string, { runs: number; tokens: number }>();
  let tokens = 0;
  for (const r of rows) {
    const t = (r.input_tokens ?? 0) + (r.output_tokens ?? 0);
    tokens += t;
    const cur = byTask.get(r.task) ?? { runs: 0, tokens: 0 };
    byTask.set(r.task, { runs: cur.runs + 1, tokens: cur.tokens + t });
  }
  return {
    runs: rows.length,
    tokens,
    byTask: [...byTask.entries()]
      .map(([task, v]) => ({ task, ...v }))
      .sort((a, b) => b.runs - a.runs || a.task.localeCompare(b.task)),
  };
}

/** "1.2M", "48.3K" or "950". */
export function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/** "draft-persona" → "Draft persona". */
export function taskLabel(task: string): string {
  const text = task.replace(/-/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The workspace's current usage cycle (workspace_usage_cycle, migration 0048). */
export interface UsageCycle {
  start: string;
  end: string;
  /** True when the cycle follows a bought subscription, false when it counts from workspace creation. */
  paid: boolean;
}

/** "14 Jan 2027", the same wherever the viewer is (UTC date). */
export function formatCycleDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** The line under "AI this month": when the allowance resets and why that day. */
export function resetLine(cycle: UsageCycle): string {
  const when = formatCycleDate(cycle.end);
  return cycle.paid
    ? `Resets on ${when}, then every month on the day you bought your plan.`
    : `Resets on ${when}, then every 30 days from the day this workspace was created.`;
}

export interface UpgradePrompt {
  label: string;
  hint: string;
}

/** The upgrade nudge for a plan, or null when there is nothing higher (Atlas). */
export function upgradePrompt(effectivePlan: string, onTrial: boolean): UpgradePrompt | null {
  if (effectivePlan === 'atlas') return null;
  if (effectivePlan === 'pro') {
    return onTrial
      ? {
          label: 'Choose a plan',
          hint: 'Keep Pro and Motif after your trial ends, or move up to Atlas.',
        }
      : {
          label: 'Upgrade to Atlas',
          hint: 'More deep runs with Chorus and a larger AI allowance.',
        };
  }
  return {
    label: 'Upgrade your plan',
    hint: 'Pro adds Motif and unlimited transcription; Atlas adds Chorus deep runs and more.',
  };
}
