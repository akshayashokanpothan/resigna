import { describe, expect, it } from 'vitest';
import {
  accessLabel,
  colorForUser,
  countByAuthor,
  endOfDayIso,
  filterByAuthor,
  initials,
  isAiAuthored,
  periodArgs,
  periodSummary,
  AI_COLOR,
  AUTHOR_COLORS,
} from './people';
import type { ProjectPerson } from '../types/collaboration.types';

const person = (userId: string, name: string): ProjectPerson => ({
  userId,
  name,
  email: null,
  kind: 'member',
  role: 'member',
});
const people = [person('b', 'Ben Member'), person('a', 'Asha Owner')];
const now = new Date('2026-12-14T10:00:00Z');

describe('colours and names', () => {
  it('gives each person a stable colour by their place in the sorted list', () => {
    expect(colorForUser('a', people)).toBe(AUTHOR_COLORS[0]);
    expect(colorForUser('b', people)).toBe(AUTHOR_COLORS[1]);
    expect(colorForUser(null, people)).toBe(AI_COLOR);
  });
  it('makes initials', () => {
    expect(initials('Asha Owner')).toBe('AO');
    expect(initials('  ben ')).toBe('B');
    expect(initials('')).toBe('?');
  });
});

describe('author filters', () => {
  const items = [
    { id: 1, createdBy: 'a', origin: 'human' },
    { id: 2, createdBy: 'b', origin: 'human' },
    { id: 3, createdBy: 'b', origin: 'ai' },
    { id: 4, createdBy: null, origin: 'ai' },
  ];
  it('shows everything for everyone', () => {
    expect(filterByAuthor(items, 'everyone', 'a')).toHaveLength(4);
  });
  it('filters to me, to a person, and to AI', () => {
    expect(filterByAuthor(items, 'me', 'a').map((i) => i.id)).toEqual([1]);
    expect(filterByAuthor(items, 'b', 'a').map((i) => i.id)).toEqual([2, 3]);
    expect(filterByAuthor(items, 'ai', 'a').map((i) => i.id)).toEqual([3, 4]);
    expect(filterByAuthor(items, 'me', null)).toEqual([]);
  });
  it('counts per author and spots untaken AI items', () => {
    expect(countByAuthor(items).get('b')).toBe(2);
    expect(countByAuthor(items).get(null)).toBe(1);
    expect(isAiAuthored(items[3]!)).toBe(true);
    expect(isAiAuthored(items[2]!)).toBe(false);
  });
});

describe('access periods', () => {
  it('labels the end of access', () => {
    expect(accessLabel(null, now)).toEqual({ text: 'No end date', tone: 'none' });
    expect(accessLabel('2026-12-14T09:00:00Z', now).tone).toBe('ended');
    expect(accessLabel('2026-12-14T20:00:00Z', now)).toEqual({ text: 'Ends today', tone: 'soon' });
    expect(accessLabel('2026-12-16T10:00:00Z', now)).toEqual({
      text: 'Ends in 2 days',
      tone: 'soon',
    });
    expect(accessLabel('2027-01-13T10:00:00Z', now)).toEqual({
      text: 'Ends in 30 days',
      tone: 'ok',
    });
  });
  it('turns a period into server arguments', () => {
    expect(periodArgs({ kind: 'days', days: 7 })).toEqual({ days: 7, until: null });
    expect(periodArgs({ kind: 'until', until: 'x' })).toEqual({ days: null, until: 'x' });
    expect(periodArgs({ kind: 'none' })).toEqual({ days: null, until: null });
  });
  it('summarises the choice', () => {
    expect(periodSummary({ kind: 'none' }, now)).toContain('No end date');
    expect(periodSummary({ kind: 'days', days: 30 }, now)).toContain('13 Jan 2027');
  });
  it('reads a date input as the end of that day', () => {
    expect(endOfDayIso('not a date')).toBeNull();
    expect(endOfDayIso('2027-01-13')).toMatch(/^2027-01-1[34]T/);
  });
});
