import { describe, expect, it } from 'vitest';
import { ago, inr, usd, withinDays } from './ui';

describe('admin ui helpers', () => {
  it('formats rupees with Indian grouping and dollars with sensible decimals', () => {
    expect(inr(1648900)).toBe('₹16,48,900');
    expect(usd(1.5)).toBe('$1.50');
    expect(usd(250)).toBe('$250');
  });

  it('says how long ago something happened', () => {
    expect(ago(null)).toBe('Never');
    expect(ago(new Date(Date.now() - 5 * 60_000).toISOString())).toBe('5 min ago');
    expect(ago(new Date(Date.now() - 3 * 3600_000).toISOString())).toBe('3 h ago');
    expect(ago(new Date(Date.now() - 24 * 3600_000 * 1.2).toISOString())).toBe('Yesterday');
    expect(ago(new Date(Date.now() - 24 * 3600_000 * 9).toISOString())).toBe('9 days ago');
  });

  it('checks whether a date falls inside a window', () => {
    expect(withinDays(new Date(Date.now() - 2 * 86400000).toISOString(), 30)).toBe(true);
    expect(withinDays(new Date(Date.now() - 40 * 86400000).toISOString(), 30)).toBe(false);
  });
});
