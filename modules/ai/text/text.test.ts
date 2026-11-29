import { describe, expect, it } from 'vitest';
import { locateQuote } from './locate';
import { findPatternPii, maskRanges } from './pii-patterns';

describe('locateQuote', () => {
  const text = 'P04: I called the hospital — twice!  Then I “gave up”.';

  it('finds an exact quote', () => {
    const r = locateQuote(text, 'I called the hospital');
    expect(r && text.slice(r.start, r.end)).toBe('I called the hospital');
  });

  it('tolerates whitespace, dashes and curly quotes, keeping the source characters', () => {
    const r = locateQuote(text, 'the hospital - twice! Then I "gave up".');
    expect(r && text.slice(r.start, r.end)).toBe('the hospital — twice!  Then I “gave up”.');
  });

  it('strips wrapping quote marks and ellipses', () => {
    const r = locateQuote(text, '“…I called the hospital…”');
    expect(r && text.slice(r.start, r.end)).toBe('I called the hospital');
  });

  it('falls back to a case-insensitive match', () => {
    const r = locateQuote(text, 'i CALLED the hospital');
    expect(r && text.slice(r.start, r.end)).toBe('I called the hospital');
  });

  it('returns null for words that are not there', () => {
    expect(locateQuote(text, 'I booked online')).toBeNull();
    expect(locateQuote(text, '   ')).toBeNull();
  });

  it('keeps emoji whole', () => {
    const t = 'A: great 😀 really';
    const r = locateQuote(t, 'GREAT 😀');
    expect(r && t.slice(r.start, r.end)).toBe('great 😀');
  });
});

describe('findPatternPii', () => {
  it('finds emails and phone numbers', () => {
    const t = 'Mail me at jane.doe@example.co.uk or call +91 98765 43210 today.';
    expect(findPatternPii(t).map((m) => [m.category, m.text])).toEqual([
      ['email', 'jane.doe@example.co.uk'],
      ['phone', '+91 98765 43210'],
    ]);
  });

  it('ignores dates, times, short numbers and timestamps', () => {
    const t = 'On 2026-11-29 at 00:12:34 I paid 1200 rupees, order 12345.';
    expect(findPatternPii(t)).toEqual([]);
  });

  it('masks ranges', () => {
    expect(maskRanges('a b c', [{ start: 2, end: 3 }])).toBe('a [personal data] c');
  });
});
