import { describe, expect, it } from 'vitest';
import {
  allowanceSummary,
  billableMinutes,
  overLimitMessage,
  resetDate,
  type TranscriptionAllowance,
} from './allowance';

const free = (used: number): TranscriptionAllowance => ({
  plan: 'free',
  usedMinutes: used,
  limitMinutes: 120,
});
const now = new Date('2026-11-30T10:00:00Z');

describe('transcription allowance', () => {
  it('counts whole minutes, rounded up, at least one', () => {
    expect(billableMinutes(0.5)).toBe(1);
    expect(billableMinutes(60)).toBe(1);
    expect(billableMinutes(61)).toBe(2);
    expect(billableMinutes(1032)).toBe(18);
  });

  it('resets on the 1st of next month, across a year end', () => {
    expect(resetDate(now)).toBe('1 December');
    expect(resetDate(new Date('2026-12-15T00:00:00Z'))).toBe('1 January');
  });

  it('lets a recording through when it fits, including landing exactly on the limit', () => {
    expect(overLimitMessage(free(102), 18 * 60, now)).toBeNull();
    expect(overLimitMessage(free(0), 1032, now)).toBeNull();
  });

  it('explains a recording that would go over', () => {
    expect(overLimitMessage(free(110), 1032, now)).toBe(
      'This recording is 18 minutes, and your workspace has 10 minutes of its 120 free minutes left this month. The free minutes reset on 1 December. The paid plan has no limit.',
    );
    expect(overLimitMessage(free(120), 30, now)).toMatch(/^Your workspace has used its 120 free/);
  });

  it('never limits the paid plan', () => {
    const paid: TranscriptionAllowance = { plan: 'paid', usedMinutes: 900, limitMinutes: null };
    expect(overLimitMessage(paid, 86_000, now)).toBeNull();
    expect(allowanceSummary(paid, now)).toBe('Paid plan: no limit on transcription minutes.');
  });

  it('summarises minutes left', () => {
    expect(allowanceSummary(free(78), now)).toBe(
      'Free plan: 42 of 120 transcription minutes left this month. Resets on 1 December.',
    );
  });
});
