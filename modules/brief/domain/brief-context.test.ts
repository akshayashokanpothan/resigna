import { describe, expect, it } from 'vitest';
import {
  describeBriefTag,
  matchesOffLimits,
  offLimitsPatterns,
  validateBriefTag,
  withoutOffLimits,
  type AiBrief,
} from './brief-context';

const brief: AiBrief = {
  questions: ['Why do shoppers abandon checkout?', 'Who decides?'],
  decision: null,
  goal: null,
  hypotheses: [{ id: 'h1', text: 'Shipping costs surprise people' }],
};

describe('off-limits filter', () => {
  it('matches whole words and phrases, case-insensitively', () => {
    const p = offLimitsPatterns(['salary', 'home address']);
    expect(matchesOffLimits('My Salary is private', p)).toBe(true);
    expect(matchesOffLimits('I gave my home address', p)).toBe(true);
    expect(matchesOffLimits('salaried staff', p)).toBe(false);
  });
  it('escapes regex characters in terms', () => {
    expect(matchesOffLimits('costs $5x (approx)', offLimitsPatterns(['$5 (approx)']))).toBe(false);
    expect(matchesOffLimits('a.b', offLimitsPatterns(['a.b']))).toBe(true);
    expect(matchesOffLimits('axb', offLimitsPatterns(['a.b']))).toBe(false);
  });
  it('holds back matching items and counts them', () => {
    const r = withoutOffLimits(['fine', 'my salary', 'ok'], (s) => s, ['salary']);
    expect(r.kept).toEqual(['fine', 'ok']);
    expect(r.heldBack).toBe(1);
  });
  it('does nothing with no terms', () => {
    expect(withoutOffLimits(['a'], (s) => s, []).heldBack).toBe(0);
  });
});

describe('validateBriefTag', () => {
  it('keeps real question numbers and hypothesis ids', () => {
    expect(
      validateBriefTag(
        { relevantTo: 'Q2', hypothesis: { id: 'h1', stance: 'contradicts' } },
        brief,
      ),
    ).toEqual({ question: 2, outside: false, hypothesisId: 'h1', stance: 'contradicts' });
  });
  it('drops made-up ids and out-of-range questions', () => {
    expect(
      validateBriefTag({ relevantTo: '9', hypothesis: { id: 'zz', stance: 'supports' } }, brief),
    ).toEqual({ question: null, outside: false, hypothesisId: null, stance: null });
  });
  it('flags outside the brief', () => {
    expect(validateBriefTag({ relevantTo: 'outside' }, brief).outside).toBe(true);
  });
});

describe('describeBriefTag', () => {
  it('names the assumption, the question or outside', () => {
    expect(
      describeBriefTag(
        { question: null, outside: false, hypothesisId: 'h1', stance: 'supports' },
        brief,
      ),
    ).toBe('Supports: Shipping costs surprise people');
    expect(
      describeBriefTag({ question: 1, outside: false, hypothesisId: null, stance: null }, brief),
    ).toBe('Answers question 1');
    expect(
      describeBriefTag({ question: null, outside: true, hypothesisId: null, stance: null }, brief),
    ).toBe('Outside the brief');
  });
});
