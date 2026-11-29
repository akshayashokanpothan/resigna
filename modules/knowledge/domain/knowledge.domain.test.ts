import { describe, expect, it } from 'vitest';
import { formatMs, pieces, stripSpeakerLabel, trimRange } from './knowledge.domain';

describe('pieces', () => {
  it('cuts text at highlight edges and records overlaps', () => {
    expect(
      pieces(0, 10, [
        { id: 'a', start: 2, end: 6 },
        { id: 'b', start: 4, end: 12 },
      ]),
    ).toEqual([
      { start: 0, end: 2, evidenceIds: [] },
      { start: 2, end: 4, evidenceIds: ['a'] },
      { start: 4, end: 6, evidenceIds: ['a', 'b'] },
      { start: 6, end: 10, evidenceIds: ['b'] },
    ]);
  });
  it('ignores highlights outside the block', () => {
    expect(pieces(5, 8, [{ id: 'a', start: 0, end: 5 }])).toEqual([
      { start: 5, end: 8, evidenceIds: [] },
    ]);
  });
});

describe('trimRange', () => {
  it('drops surrounding whitespace and handles reversed ranges', () => {
    expect(trimRange('  hello  ', 0, 9)).toEqual([2, 7]);
    expect(trimRange('ab cd', 5, 3)).toEqual([3, 5]);
    expect(trimRange('   ', 0, 3)).toBeNull();
  });
});

describe('stripSpeakerLabel', () => {
  const text = '[00:01:05] P04: I called again.';
  it('skips the timestamp and speaker label at the start of a turn', () => {
    expect(text.slice(stripSpeakerLabel(text, 0, 'P04'))).toBe('I called again.');
  });
  it('leaves other selections alone', () => {
    expect(stripSpeakerLabel(text, 18, 'P04')).toBe(18);
    expect(stripSpeakerLabel(text, 0, null)).toBe(0);
  });
});

describe('formatMs', () => {
  it('formats minutes and hours', () => {
    expect(formatMs(75_000)).toBe('1:15');
    expect(formatMs(3_725_000)).toBe('1:02:05');
  });
});
