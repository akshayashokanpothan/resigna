import { describe, expect, it } from 'vitest';
import { cleanList, emptyBrief, isBriefEmpty, missingSteps, stepFilled } from './brief.domain';

describe('brief domain', () => {
  it('an empty brief is empty and misses every required step', () => {
    const b = emptyBrief();
    expect(isBriefEmpty(b)).toBe(true);
    expect(missingSteps(b)).toEqual(['questions', 'decision', 'goal', 'process', 'assumptions']);
  });

  it('filling a step removes it from the missing list', () => {
    const b = {
      ...emptyBrief(),
      researchQuestions: ['Why do people leave?'],
      goalType: 'explore' as const,
    };
    expect(stepFilled('questions', b)).toBe(true);
    expect(missingSteps(b)).not.toContain('goal');
    expect(isBriefEmpty(b)).toBe(false);
  });

  it('context is optional and never counts as missing', () => {
    expect(missingSteps(emptyBrief())).not.toContain('context');
  });

  it('cleanList trims, drops blanks and duplicates, and caps', () => {
    expect(cleanList([' a ', '', 'A', 'b', 'c'], 2)).toEqual(['a', 'b']);
  });
});
