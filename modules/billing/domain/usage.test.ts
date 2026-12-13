import { describe, expect, it } from 'vitest';
import { formatTokens, summariseRuns, taskLabel, usageLevel, usagePercent } from './usage';

describe('usage helpers', () => {
  it('levels: amber from 80%, red at the limit', () => {
    expect(usageLevel(79, 100)).toBe('ok');
    expect(usageLevel(80, 100)).toBe('warn');
    expect(usageLevel(100, 100)).toBe('full');
    expect(usageLevel(5, null)).toBe('ok');
  });
  it('percent is capped and safe without a limit', () => {
    expect(usagePercent(150, 100)).toBe(100);
    expect(usagePercent(1, 3)).toBe(33);
    expect(usagePercent(4, null)).toBe(0);
  });
  it('summarises runs by task, busiest first', () => {
    const s = summariseRuns([
      { task: 'a', model: 'm', input_tokens: 10, output_tokens: 5 },
      { task: 'b', model: 'm', input_tokens: 1, output_tokens: null },
      { task: 'b', model: 'm', input_tokens: 2, output_tokens: 2 },
    ]);
    expect(s.runs).toBe(3);
    expect(s.tokens).toBe(20);
    expect(s.byTask[0]).toEqual({ task: 'b', runs: 2, tokens: 5 });
  });
  it('formats', () => {
    expect(formatTokens(950)).toBe('950');
    expect(formatTokens(48300)).toBe('48.3K');
    expect(formatTokens(1_200_000)).toBe('1.2M');
    expect(taskLabel('draft-persona')).toBe('Draft persona');
  });
});
