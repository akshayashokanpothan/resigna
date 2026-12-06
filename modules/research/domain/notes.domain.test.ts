import { describe, expect, it } from 'vitest';
import { formatClock, parseClock, parseNotes } from './notes.domain';

describe('parseClock', () => {
  it('reads mm:ss and hh:mm:ss', () => {
    expect(parseClock('12:40')).toBe(760_000);
    expect(parseClock('1:02:15')).toBe(3_735_000);
    expect(parseClock('75:30')).toBe(4_530_000);
  });
  it('rejects impossible times', () => {
    expect(parseClock('12:75')).toBeNull();
    expect(parseClock('1:75:00')).toBeNull();
  });
});

describe('formatClock', () => {
  it('formats with and without hours', () => {
    expect(formatClock(760_000)).toBe('12:40');
    expect(formatClock(3_735_000)).toBe('1:02:15');
    expect(formatClock(5_000)).toBe('0:05');
  });
});

describe('parseNotes without timestamps', () => {
  it('makes one note per line and drops bullets and blanks', () => {
    expect(
      parseNotes('- seemed tired\n\n* hesitated at pricing\n12:40 not a time here', false),
    ).toEqual([
      { content: 'seemed tired', tsMs: null },
      { content: 'hesitated at pricing', tsMs: null },
      { content: '12:40 not a time here', tsMs: null },
    ]);
  });
});

describe('parseNotes with timestamps', () => {
  it('reads the accepted formats', () => {
    const notes = parseNotes(
      [
        '12:40 seemed unsure',
        '[13:05] paused',
        '(1:02:15) sighed',
        '14:00 - laughed',
        '15:00: leaned in',
      ].join('\n'),
      true,
    );
    expect(notes.map((n) => [n.tsMs, n.content])).toEqual([
      [760_000, 'seemed unsure'],
      [785_000, 'paused'],
      [3_735_000, 'sighed'],
      [840_000, 'laughed'],
      [900_000, 'leaned in'],
    ]);
  });
  it('continues a note on lines without a time', () => {
    expect(parseNotes('12:40 seemed unsure\nlooked away\n13:00 smiled', true)).toEqual([
      { content: 'seemed unsure\nlooked away', tsMs: 760_000 },
      { content: 'smiled', tsMs: 780_000 },
    ]);
  });
  it('keeps lines before the first time as untimed notes', () => {
    expect(parseNotes('overall calm\n12:40 unsure', true)).toEqual([
      { content: 'overall calm', tsMs: null },
      { content: 'unsure', tsMs: 760_000 },
    ]);
  });
  it('treats an invalid time as plain text', () => {
    expect(parseNotes('12:75 odd', true)).toEqual([{ content: '12:75 odd', tsMs: null }]);
  });
  it('does not mistake a number for a time', () => {
    expect(parseNotes('3 people interrupted', true)).toEqual([
      { content: '3 people interrupted', tsMs: null },
    ]);
  });
});
