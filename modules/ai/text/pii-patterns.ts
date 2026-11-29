/**
 * Personal data that a pattern finds reliably, with no AI: email addresses
 * and phone numbers. Returns UTF-16 ranges into the text. The AI looks for
 * the rest (names, addresses, employers); a person confirms either kind.
 */

export interface PatternMatch {
  start: number;
  end: number;
  text: string;
  category: 'email' | 'phone';
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
// Digits with spaces, dots, dashes or brackets between; checked for 9–15 digits below.
const PHONE = /(?<![\w:])\+?\(?\d[\d\s().-]{6,}\d(?![\w:])/g;

export function findPatternPii(text: string): PatternMatch[] {
  const found: PatternMatch[] = [];
  for (const m of text.matchAll(EMAIL)) {
    found.push({ start: m.index, end: m.index + m[0].length, text: m[0], category: 'email' });
  }
  for (const m of text.matchAll(PHONE)) {
    const value = m[0].trim();
    const digits = value.replace(/\D/g, '').length;
    if (digits < 9 || digits > 15) continue;
    // Dates and times such as 2026-11-29 or 12.30.45 are not phone numbers.
    if (/^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/.test(value)) continue;
    const start = m.index + m[0].indexOf(value);
    if (found.some((f) => start < f.end && start + value.length > f.start)) continue;
    found.push({ start, end: start + value.length, text: value, category: 'phone' });
  }
  return found.sort((a, b) => a.start - b.start);
}

/** Replaces each range with a marker, so confirmed personal data isn't sent to AI again. */
export function maskRanges(text: string, ranges: { start: number; end: number }[]): string {
  let out = '';
  let at = 0;
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    if (r.start < at) continue;
    out += text.slice(at, r.start) + '[personal data]';
    at = r.end;
  }
  return out + text.slice(at);
}
