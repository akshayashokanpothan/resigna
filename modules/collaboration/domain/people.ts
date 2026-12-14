import type { AccessPeriod, AuthorFilter, ProjectPerson } from '../types/collaboration.types';

/** Author colours. Fixed order; a person's colour is their place in the project's list. */
export const AUTHOR_COLORS = [
  '#6E5CF6',
  '#2FBF9B',
  '#F59E4C',
  '#E4639A',
  '#4FA3F7',
  '#B5C23A',
] as const;
export const AI_COLOR = '#6B7285';

export function colorForUser(userId: string | null | undefined, people: ProjectPerson[]): string {
  if (!userId) return AI_COLOR;
  const ids = [...people].map((p) => p.userId).sort();
  const i = ids.indexOf(userId);
  return AUTHOR_COLORS[(i < 0 ? 0 : i) % AUTHOR_COLORS.length]!;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const a = parts[0]![0]!;
  const b = parts.length > 1 ? parts[parts.length - 1]![0]! : '';
  return (a + b).toUpperCase();
}

export function personName(userId: string | null | undefined, people: ProjectPerson[]): string {
  if (!userId) return 'Former member';
  return people.find((p) => p.userId === userId)?.name || 'Former member';
}

interface Authored {
  createdBy?: string | null;
  origin?: string | null;
}

/** An item shows under "AI suggestions" when the AI wrote it and nobody has taken it over. */
export function isAiAuthored(item: Authored): boolean {
  return item.origin === 'ai' && !item.createdBy;
}

export function filterByAuthor<T extends Authored>(
  items: T[],
  filter: AuthorFilter,
  me: string | null,
): T[] {
  if (filter === 'everyone') return items;
  if (filter === 'ai') return items.filter((i) => i.origin === 'ai');
  const id = filter === 'me' ? me : filter;
  return items.filter((i) => !!id && i.createdBy === id);
}

/** Items per author (null key = nobody, e.g. imported). */
export function countByAuthor<T extends Authored>(items: T[]): Map<string | null, number> {
  const counts = new Map<string | null, number>();
  for (const item of items) {
    const key = item.createdBy ?? null;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

const DAY = 86_400_000;

export interface AccessLabel {
  text: string;
  tone: 'ok' | 'soon' | 'ended' | 'none';
}

/** "Ends in 5 days", "Ends today", "Ended", "No end date". Warns in the last 3 days. */
export function accessLabel(expiresAt: string | null, now: Date = new Date()): AccessLabel {
  if (!expiresAt) return { text: 'No end date', tone: 'none' };
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (ms <= 0) return { text: 'Ended', tone: 'ended' };
  const days = Math.ceil(ms / DAY);
  if (days <= 1) return { text: 'Ends today', tone: 'soon' };
  return { text: `Ends in ${days} days`, tone: days <= 3 ? 'soon' : 'ok' };
}

/** The server arguments for an access period. */
export function periodArgs(period: AccessPeriod): { days: number | null; until: string | null } {
  if (period.kind === 'days') return { days: period.days, until: null };
  if (period.kind === 'until') return { days: null, until: period.until };
  return { days: null, until: null };
}

export function periodEnd(period: AccessPeriod, now: Date = new Date()): Date | null {
  if (period.kind === 'days') return new Date(now.getTime() + period.days * DAY);
  if (period.kind === 'until') return new Date(period.until);
  return null;
}

export function periodSummary(period: AccessPeriod, now: Date = new Date()): string {
  const end = periodEnd(period, now);
  if (!end) return 'No end date. You can end access any time.';
  const when = end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return period.kind === 'days'
    ? `Starts when they accept, then ends about ${when}. You can extend or remove access any time.`
    : `Ends ${when}. You can extend or remove access any time.`;
}

/** A custom end date as the end of that day in the person's own time zone. */
export function endOfDayIso(dateInput: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) return null;
  const d = new Date(`${dateInput}T23:59:59`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
