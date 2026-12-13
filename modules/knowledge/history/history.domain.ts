import type { CheckpointDiff, EvidenceCheckpoint } from './history.types';

/** Plans keep automatic checkpoints for this long. Plan limits (Free 3, Pro 30, Atlas 365) are phase 3. */
export const DEFAULT_KEEP_DAYS = 30;

export function checkpointTitle(cp: Pick<EvidenceCheckpoint, 'kind' | 'reason' | 'label'>): string {
  if (cp.kind === 'named') return cp.label ?? 'Saved version';
  switch (cp.reason) {
    case 'before_ai':
      return 'Before AI extraction';
    case 'before_delete':
      return 'Before removing a quote';
    case 'before_restore':
      return 'Before a restore';
    default:
      return 'Daily checkpoint';
  }
}

export function kindLabel(kind: EvidenceCheckpoint['kind']): string {
  return kind === 'named' ? 'named' : kind === 'safety' ? 'safety' : 'auto';
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function checkpointSummary(
  cp: Pick<EvidenceCheckpoint, 'quoteCount' | 'acceptedCount'>,
): string {
  return `${plural(cp.quoteCount, 'quote')} · ${cp.acceptedCount} accepted`;
}

/** Groups checkpoints (newest first) under "Today", "Yesterday" or the date. */
export function groupByDay<T extends { createdAt: string }>(
  items: T[],
  now: Date = new Date(),
): { label: string; items: T[] }[] {
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const groups: { key: string; label: string; items: T[] }[] = [];
  for (const item of items) {
    const d = new Date(item.createdAt);
    const key = dayKey(d);
    let group = groups.find((g) => g.key === key);
    if (!group) {
      const label =
        key === today
          ? 'Today'
          : key === yesterday
            ? 'Yesterday'
            : new Intl.DateTimeFormat('en-US', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              }).format(d);
      group = { key, label, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups.map(({ label, items: list }) => ({ label, items: list }));
}

export function isEmptyDiff(diff: CheckpointDiff): boolean {
  return (
    diff.restored === 0 &&
    diff.removed === 0 &&
    diff.statusChanged === 0 &&
    diff.linksRestored === 0 &&
    diff.linksRemoved === 0
  );
}

/** One line on what a restore does to what the researcher built on this evidence. */
export function impactLines(diff: CheckpointDiff): string[] {
  const lines: string[] = [];
  for (const t of diff.themes) {
    lines.push(`Theme “${t.name}” loses ${plural(t.lose, 'accepted quote')}. The theme is kept.`);
  }
  if (diff.insightsAtRisk.length > 0) {
    lines.push(
      `${plural(diff.insightsAtRisk.length, 'insight')} would have no accepted supporting quote left and need evidence.`,
    );
  }
  if (diff.removed > 0) {
    lines.push(
      `${plural(diff.removed, 'sticky', 'stickies')} for removed quotes disappear from FigJam at the next sync.`,
    );
  }
  return lines;
}
