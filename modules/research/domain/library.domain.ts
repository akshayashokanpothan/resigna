/**
 * Research page (redesign of 2 Dec 2026, options B + C): one result model for
 * search hits and "See all" lists, the left-hand filters, and the transcript
 * context shown in the preview pane. Pure functions; the components only render.
 */
import type { KnowledgeSearchResults, LibraryBrowse, LibraryKind } from '@/modules/knowledge';
import { ROUTES } from '@/shared/constants/routes';
import type { SearchResults, SourceType } from '../types/research.types';
import { SOURCE_TYPE_LABELS } from './research.domain';

export type ResultKind = LibraryKind | 'study' | 'project';
export type ResultStatus = 'accepted' | 'draft';

export const RESULT_KINDS: ResultKind[] = [
  'insight',
  'theme',
  'quote',
  'source',
  'study',
  'project',
];

export const KIND_LABELS: Record<ResultKind, { one: string; many: string }> = {
  insight: { one: 'Insight', many: 'Insights' },
  theme: { one: 'Theme', many: 'Themes' },
  quote: { one: 'Quote', many: 'Quotes' },
  source: { one: 'Source', many: 'Sources' },
  study: { one: 'Study', many: 'Studies' },
  project: { one: 'Project', many: 'Projects' },
};

/** "See all" lists exist for these kinds; `?type=` in the URL names one. */
export function parseLibraryKind(value: string | null): LibraryKind | null {
  return value === 'insight' || value === 'theme' || value === 'quote' || value === 'source'
    ? value
    : null;
}

const CONFIDENCE = { low: 'Low', medium: 'Medium', high: 'High' } as const;

export interface ResultItem {
  kind: ResultKind;
  id: string;
  projectId: string;
  /** Project name, or null for a project row. */
  projectName: string | null;
  /** The line shown in the list: statement, theme name, the quote, a title. */
  title: string;
  /** A second line: description, goal or the matching text. */
  snippet: string | null;
  /** Short facts after the title, e.g. "Accepted insight · 4 quotes". */
  meta: string;
  status: ResultStatus | null;
  /** Participant label (quotes and sources), for the Participant filter. */
  participant: string | null;
  href: string;
  /** Quotes and sources: the source to open. */
  sourceId: string | null;
  createdAt: string | null;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type NameOf = (projectId: string) => string;

function insightItem(
  i: {
    id: string;
    projectId: string;
    statement: string;
    description: string | null;
    status: ResultStatus;
    confidence: 'low' | 'medium' | 'high' | null;
    quoteCount?: number;
    createdAt?: string;
  },
  name: NameOf,
): ResultItem {
  return {
    kind: 'insight',
    id: i.id,
    projectId: i.projectId,
    projectName: name(i.projectId),
    title: i.statement,
    snippet: i.description,
    meta: [
      i.status === 'draft' ? 'Draft insight' : 'Accepted insight',
      i.confidence ? `${CONFIDENCE[i.confidence]} confidence` : null,
      i.quoteCount !== undefined ? plural(i.quoteCount, 'quote') : null,
    ]
      .filter(Boolean)
      .join(' · '),
    status: i.status,
    participant: null,
    href: `${ROUTES.project(i.projectId, 'insights')}#insight-${i.id}`,
    sourceId: null,
    createdAt: i.createdAt ?? null,
  };
}

function themeItem(
  t: {
    id: string;
    projectId: string;
    name: string;
    description: string | null;
    observationCount: number;
    createdAt?: string;
  },
  name: NameOf,
): ResultItem {
  return {
    kind: 'theme',
    id: t.id,
    projectId: t.projectId,
    projectName: name(t.projectId),
    title: t.name,
    snippet: t.description,
    meta: `Theme · ${plural(t.observationCount, 'observation')}`,
    status: 'accepted',
    participant: null,
    href: `${ROUTES.project(t.projectId, 'themes')}#theme-${t.id}`,
    sourceId: null,
    createdAt: t.createdAt ?? null,
  };
}

function quoteItem(
  q: {
    id: string;
    projectId: string;
    sourceId: string;
    text: string;
    sourceTitle: string;
    speaker: string | null;
    createdAt?: string;
  },
  name: NameOf,
): ResultItem {
  return {
    kind: 'quote',
    id: q.id,
    projectId: q.projectId,
    projectName: name(q.projectId),
    title: q.text,
    snippet: null,
    meta: [q.speaker, q.sourceTitle].filter(Boolean).join(' · '),
    status: 'accepted',
    participant: q.speaker,
    href: ROUTES.source(q.projectId, q.sourceId, q.id),
    sourceId: q.sourceId,
    createdAt: q.createdAt ?? null,
  };
}

function sourceItem(
  s: {
    id: string;
    projectId: string;
    title: string;
    sourceType: string;
    snippet?: string | null;
    participantLabel?: string | null;
    createdAt?: string;
  },
  name: NameOf,
): ResultItem {
  return {
    kind: 'source',
    id: s.id,
    projectId: s.projectId,
    projectName: name(s.projectId),
    title: s.title,
    snippet: s.snippet ?? null,
    meta: SOURCE_TYPE_LABELS[s.sourceType as SourceType] ?? 'Source',
    status: null,
    participant: s.participantLabel ?? null,
    href: ROUTES.source(s.projectId, s.id),
    sourceId: s.id,
    createdAt: s.createdAt ?? null,
  };
}

/** Search hits as one list: what was learned first, then where it came from. */
export function itemsFromSearch(
  knowledge: KnowledgeSearchResults,
  research: SearchResults,
  name: NameOf,
): ResultItem[] {
  return [
    ...knowledge.insights.map((i) => insightItem(i, name)),
    ...knowledge.themes.map((t) => themeItem(t, name)),
    ...knowledge.quotes.map((q) => quoteItem(q, name)),
    ...research.sources.map((s) => sourceItem(s, name)),
    ...research.studies.map((s): ResultItem => ({
      kind: 'study',
      id: s.id,
      projectId: s.projectId,
      projectName: name(s.projectId),
      title: s.title,
      snippet: s.goal,
      meta: 'Study',
      status: null,
      participant: null,
      href: ROUTES.study(s.projectId, s.id),
      sourceId: null,
      createdAt: null,
    })),
    ...research.projects.map((p): ResultItem => ({
      kind: 'project',
      id: p.id,
      projectId: p.id,
      projectName: p.name,
      title: p.name,
      snippet: p.description,
      meta: 'Project',
      status: null,
      participant: null,
      href: ROUTES.project(p.id),
      sourceId: null,
      createdAt: null,
    })),
  ];
}

/** A "See all" list as result items. */
export function itemsFromBrowse(browse: LibraryBrowse, name: NameOf): ResultItem[] {
  switch (browse.kind) {
    case 'insight':
      return browse.items.map((i) => insightItem(i, name));
    case 'theme':
      return browse.items.map((t) => themeItem(t, name));
    case 'quote':
      return browse.items.map((q) => quoteItem(q, name));
    case 'source':
      return browse.items.map((s) => sourceItem(s, name));
  }
}

// Filters ---------------------------------------------------------------------------------

export type DateRange = 'any' | '7d' | '30d' | '90d';

export const DATE_RANGES: { value: DateRange; label: string; days: number | null }[] = [
  { value: 'any', label: 'Any time', days: null },
  { value: '7d', label: 'Last 7 days', days: 7 },
  { value: '30d', label: 'Last 30 days', days: 30 },
  { value: '90d', label: 'Last 90 days', days: 90 },
];

export interface ResultFilters {
  /** Empty means every kind; likewise for the other lists. */
  kinds: ResultKind[];
  projects: string[];
  participants: string[];
  statuses: ResultStatus[];
  date: DateRange;
}

export const NO_FILTERS: ResultFilters = {
  kinds: [],
  projects: [],
  participants: [],
  statuses: [],
  date: 'any',
};

export function activeFilterCount(f: ResultFilters): number {
  return (
    f.kinds.length +
    f.projects.length +
    f.participants.length +
    f.statuses.length +
    (f.date === 'any' ? 0 : 1)
  );
}

export function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/**
 * The items that pass every filter. Within one group the choices are "any of";
 * across groups, "all of". Status and participant filters leave out items that
 * have no status or participant (a project has neither). `dates` fills in
 * created dates the search didn't return.
 */
export function applyFilters(
  items: ResultItem[],
  f: ResultFilters,
  dates: Record<string, string> = {},
  now: number = Date.now(),
): ResultItem[] {
  const days = DATE_RANGES.find((r) => r.value === f.date)?.days ?? null;
  const since = days === null ? null : now - days * 24 * 60 * 60 * 1000;
  return items.filter((item) => {
    if (f.kinds.length && !f.kinds.includes(item.kind)) return false;
    if (f.projects.length && !f.projects.includes(item.projectId)) return false;
    if (f.participants.length && (!item.participant || !f.participants.includes(item.participant)))
      return false;
    if (f.statuses.length && (!item.status || !f.statuses.includes(item.status))) return false;
    if (since !== null) {
      const created = item.createdAt ?? dates[item.id];
      if (!created || Date.parse(created) < since) return false;
    }
    return true;
  });
}

export interface Facet<T extends string = string> {
  value: T;
  label: string;
  count: number;
}

export interface ResultFacets {
  kinds: Facet<ResultKind>[];
  projects: Facet[];
  participants: Facet[];
  statuses: Facet<ResultStatus>[];
}

/** The filter options with how many results each has (only options with results). */
export function facetsOf(items: ResultItem[]): ResultFacets {
  const count = <T extends string>(values: (T | null)[]) => {
    const map = new Map<T, number>();
    for (const v of values) if (v) map.set(v, (map.get(v) ?? 0) + 1);
    return map;
  };
  const kinds = count(items.map((i) => i.kind));
  const projects = count(items.map((i) => i.projectId));
  const participants = count(items.map((i) => i.participant));
  const statuses = count(items.map((i) => i.status));
  const nameOf = new Map(items.map((i) => [i.projectId, i.projectName ?? 'Project']));
  return {
    kinds: RESULT_KINDS.filter((k) => kinds.has(k)).map((k) => ({
      value: k,
      label: KIND_LABELS[k].many,
      count: kinds.get(k)!,
    })),
    projects: [...projects.entries()]
      .map(([value, n]) => ({ value, label: nameOf.get(value) ?? 'Project', count: n }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    participants: [...participants.entries()]
      .map(([value, n]) => ({ value, label: value, count: n }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
    statuses: (['accepted', 'draft'] as const)
      .filter((s) => statuses.has(s))
      .map((s) => ({
        value: s,
        label: s === 'accepted' ? 'Accepted' : 'Draft',
        count: statuses.get(s)!,
      })),
  };
}

// Quote in context --------------------------------------------------------------------------

export interface QuoteContext {
  before: string;
  quote: string;
  after: string;
  /** True when text was cut before `before` / after `after`. */
  cutBefore: boolean;
  cutAfter: boolean;
}

/**
 * The quote with some of the transcript around it, cut at line breaks where
 * possible (a transcript turn per line), else at a word. Uses the stored
 * offsets; falls back to finding the quote in the text. Null when the quote
 * can't be found in the text (e.g. the source text changed).
 */
export function quoteContext(
  text: string | null,
  quote: string,
  startOffset: number | null,
  endOffset: number | null,
  radius = 360,
): QuoteContext | null {
  if (!text) return null;
  let start = startOffset;
  let end = endOffset;
  if (start === null || end === null || end <= start || end > text.length) {
    const at = text.indexOf(quote);
    if (at < 0) return null;
    start = at;
    end = at + quote.length;
  }
  let from = Math.max(0, start - radius);
  let to = Math.min(text.length, end + radius);
  if (from > 0) {
    const line = text.indexOf('\n', from);
    if (line >= 0 && line < start) from = line + 1;
    else {
      const space = text.indexOf(' ', from);
      if (space >= 0 && space < start) from = space + 1;
    }
  }
  if (to < text.length) {
    const line = text.lastIndexOf('\n', to);
    if (line >= end) to = line;
    else {
      const space = text.lastIndexOf(' ', to);
      if (space >= end) to = space;
    }
  }
  return {
    before: text.slice(from, start),
    quote: text.slice(start, end),
    after: text.slice(end, to),
    cutBefore: from > 0,
    cutAfter: to < text.length,
  };
}

// Recent searches ------------------------------------------------------------------------

export const RECENT_SEARCHES_KEY = 'resigna-recent-searches';
export const RECENT_SEARCHES_MAX = 5;

/** Adds a search to the front of the list, without repeats (case-insensitive). */
export function addRecentSearch(list: string[], term: string): string[] {
  const clean = term.trim();
  if (!clean) return list;
  return [clean, ...list.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(
    0,
    RECENT_SEARCHES_MAX,
  );
}

export function parseRecentSearches(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value)
      ? value.filter((v): v is string => typeof v === 'string').slice(0, RECENT_SEARCHES_MAX)
      : [];
  } catch {
    return [];
  }
}
