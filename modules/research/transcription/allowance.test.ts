import { describe, expect, it } from 'vitest';
import {
  allowanceSummary,
  billableMinutes,
  overLimitMessage,
  type TranscriptionAllowance,
} from './allowance';

const free = (used: number): TranscriptionAllowance => ({
  plan: 'free',
  usedMinutes: used,
  limitMinutes: 120,
});

describe('transcription allowance', () => {
  it('counts whole minutes, rounded up, at least one', () => {
    expect(billableMinutes(0.5)).toBe(1);
    expect(billableMinutes(60)).toBe(1);
    expect(billableMinutes(61)).toBe(2);
    expect(billableMinutes(1032)).toBe(18);
  });

  it('lets a recording through when it fits, including landing exactly on the limit', () => {
    expect(overLimitMessage(free(102), 18 * 60)).toBeNull();
    expect(overLimitMessage(free(0), 1032)).toBeNull();
  });

  it('explains a recording that would go over', () => {
    expect(overLimitMessage(free(110), 1032)).toBe(
      'This recording is 18 minutes, and your workspace has 10 minutes of its 120 free minutes left this cycle. The free minutes reset every 30 days (the reset date is under Settings → Usage). The paid plan has no limit.',
    );
    expect(overLimitMessage(free(120), 30)).toMatch(/^Your workspace has used its 120 free/);
  });

  it('never limits the paid plan', () => {
    const paid: TranscriptionAllowance = { plan: 'paid', usedMinutes: 900, limitMinutes: null };
    expect(overLimitMessage(paid, 86_000)).toBeNull();
    expect(allowanceSummary(paid)).toBe('Paid plan: no limit on transcription minutes.');
  });

  it('summarises minutes left', () => {
    expect(allowanceSummary(free(78))).toBe(
      'Free plan: 42 of 120 transcription minutes left this cycle; the reset date is under Settings → Usage.',
    );
  });
});
