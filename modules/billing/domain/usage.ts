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
