import { describe, expect, it } from 'vitest';
import {
  addRecentSearch,
  applyFilters,
  facetsOf,
  itemsFromSearch,
  NO_FILTERS,
  parseLibraryKind,
  parseRecentSearches,
  quoteContext,
  type ResultItem,
} from './library.domain';
import { splitByMatch } from './research.domain';

const name = (id: string) => (id === 'p1' ? 'Remote Onboarding' : 'Clinic Booking');

const items: ResultItem[] = itemsFromSearch(
  {
    insights: [
      {
        kind: 'insight',
        id: 'i1',
        projectId: 'p1',
        statement: 'New managers are onboarded as ICs',
        description: null,
        confidence: 'high',
        status: 'accepted',
      },
      {
        kind: 'insight',
        id: 'i2',
        projectId: 'p2',
        statement: 'Onboarding is slow',
        description: null,
        confidence: null,
        status: 'draft',
      },
    ],
    themes: [
      {
        kind: 'theme',
        id: 't1',
        projectId: 'p1',
        name: 'Onboarding buddy',
        description: null,
        observationCount: 5,
      },
    ],
    quotes: [
      {
        kind: 'quote',
        id: 'q1',
        projectId: 'p1',
        sourceId: 's1',
        text: 'A manager track in onboarding',
        sourceTitle: 'interview 03',
        speaker: 'P03',
      },
    ],
  },
  {
    projects: [{ id: 'p1', name: 'Remote Onboarding', description: null }],
    studies: [],
    sources: [
      {
        id: 's1',
        projectId: 'p1',
        studyId: 'st1',
        title: 'interview 03',
        sourceType: 'interview_transcript',
        snippet: '…onboarding…',
      },
    ],
  },
  name,
);

describe('itemsFromSearch', () => {
  it('lists what was learned before where it came from', () => {
    expect(items.map((i) => i.kind)).toEqual([
      'insight',
      'insight',
      'theme',
      'quote',
      'source',
      'project',
    ]);
    expect(items[0]!.meta).toBe('Accepted insight · High confidence');
    expect(items[3]!.href).toBe('/projects/p1/sources/s1?evidence=q1');
  });
});

describe('applyFilters', () => {
  it('keeps everything with no filters', () => {
    expect(applyFilters(items, NO_FILTERS)).toHaveLength(items.length);
  });
  it('ORs within a group and ANDs across groups', () => {
    const shown = applyFilters(items, {
      ...NO_FILTERS,
      kinds: ['insight', 'theme'],
      projects: ['p1'],
    });
    expect(shown.map((i) => i.id)).toEqual(['i1', 't1']);
  });
  it('leaves out items without a status or participant when those filters are set', () => {
    expect(applyFilters(items, { ...NO_FILTERS, statuses: ['draft'] }).map((i) => i.id)).toEqual([
      'i2',
    ]);
    expect(applyFilters(items, { ...NO_FILTERS, participants: ['P03'] }).map((i) => i.id)).toEqual([
      'q1',
    ]);
  });
  it('filters by date with looked-up created dates', () => {
    const now = Date.parse('2026-12-02T12:00:00Z');
    const shown = applyFilters(
      items,
      { ...NO_FILTERS, date: '7d' },
      { i1: '2026-12-01T00:00:00Z', i2: '2026-10-01T00:00:00Z' },
      now,
    );
    expect(shown.map((i) => i.id)).toEqual(['i1']);
  });
});

describe('facetsOf', () => {
  it('counts each option', () => {
    const f = facetsOf(items);
    expect(f.kinds.find((k) => k.value === 'insight')?.count).toBe(2);
    expect(f.projects[0]).toEqual({ value: 'p1', label: 'Remote Onboarding', count: 5 });
    expect(f.statuses).toEqual([
      { value: 'accepted', label: 'Accepted', count: 3 },
      { value: 'draft', label: 'Draft', count: 1 },
    ]);
    expect(f.participants).toEqual([{ value: 'P03', label: 'P03', count: 1 }]);
  });
});

describe('quoteContext', () => {
  const text =
    'Interviewer: What would you change?\nP03: A manager track in onboarding, and access ready before day one.\nInterviewer: Why?';
  it('uses the offsets and cuts at line breaks', () => {
    const start = text.indexOf('A manager');
    const end = text.indexOf(' and access');
    const c = quoteContext(text, 'ignored', start, end, 20)!;
    expect(c.quote).toBe('A manager track in onboarding,');
    expect(c.before).toBe('P03: ');
    expect(c.cutBefore).toBe(true);
  });
  it('finds the quote when offsets are missing', () => {
    const c = quoteContext(text, 'access ready', null, null)!;
    expect(c.quote).toBe('access ready');
    expect(c.cutBefore).toBe(false);
    expect(c.cutAfter).toBe(false);
  });
  it('is null when the quote is not in the text', () => {
    expect(quoteContext(text, 'not there', null, null)).toBeNull();
    expect(quoteContext(null, 'x', 0, 1)).toBeNull();
  });
});

describe('recent searches', () => {
  it('adds to the front without repeats and keeps five', () => {
    let list: string[] = [];
    for (const t of ['a1', 'b2', 'c3', 'd4', 'e5', 'f6']) list = addRecentSearch(list, t);
    expect(list).toEqual(['f6', 'e5', 'd4', 'c3', 'b2']);
    expect(addRecentSearch(list, 'C3')).toEqual(['C3', 'f6', 'e5', 'd4', 'b2']);
  });
  it('ignores bad stored values', () => {
    expect(parseRecentSearches('nope')).toEqual([]);
    expect(parseRecentSearches('[1,"x"]')).toEqual(['x']);
  });
});

describe('parseLibraryKind', () => {
  it('accepts the four See all kinds only', () => {
    expect(parseLibraryKind('insight')).toBe('insight');
    expect(parseLibraryKind('study')).toBeNull();
    expect(parseLibraryKind(null)).toBeNull();
  });
});

describe('splitByMatch', () => {
  it('splits inside a word without adding characters', () => {
    expect(
      splitByMatch('onboarding', 'onboa')
        .map((p) => p.text)
        .join(''),
    ).toBe('onboarding');
  });
});
