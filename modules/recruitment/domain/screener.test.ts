import { describe, expect, it } from 'vitest';
import type { ScreenerQuestion } from '../types/recruitment.types';
import { cleanQuestions, scoreFit, splitList, toPublic, validateSubmission } from './screener';

const q = (id: string, accept: string[], options = ['Yes', 'No']): ScreenerQuestion => ({
  id,
  text: `Question ${id}`,
  type: 'choice',
  options,
  accept,
});

describe('scoreFit', () => {
  it('is strong when nothing is scored', () => {
    expect(scoreFit([q('a', [])], { a: 'No' })).toBe('strong');
    expect(scoreFit([], {})).toBe('strong');
  });
  it('is strong when every scored answer matches', () => {
    expect(scoreFit([q('a', ['Yes']), q('b', ['Yes'])], { a: 'Yes', b: 'Yes' })).toBe('strong');
  });
  it('is partial when at least half match', () => {
    expect(scoreFit([q('a', ['Yes']), q('b', ['Yes'])], { a: 'Yes', b: 'No' })).toBe('partial');
  });
  it('is no match when fewer than half match', () => {
    expect(
      scoreFit([q('a', ['Yes']), q('b', ['Yes']), q('c', ['Yes'])], { a: 'Yes', b: 'No', c: 'No' }),
    ).toBe('no');
  });
});

describe('cleanQuestions', () => {
  it('drops empty questions and choice questions with fewer than two options', () => {
    const out = cleanQuestions([
      { ...q('a', ['Yes']), text: ' ' },
      { ...q('b', ['Yes']), options: ['Only'] },
      { ...q('c', ['Maybe'], ['Yes', 'No']) },
    ]);
    expect(out.map((x) => x.id)).toEqual(['c']);
    expect(out[0]?.accept).toEqual([]);
  });
});

describe('validateSubmission', () => {
  const questions = [q('a', ['Yes'])];
  it('needs a name, a valid email and consent', () => {
    expect(
      validateSubmission(
        { name: '', email: 'a@b.co', consent: true, answers: { a: 'Yes' } },
        questions,
      ).ok,
    ).toBe(false);
    expect(
      validateSubmission({ name: 'A', email: 'x', consent: true, answers: { a: 'Yes' } }, questions)
        .ok,
    ).toBe(false);
    expect(
      validateSubmission(
        { name: 'A', email: 'a@b.co', consent: false, answers: { a: 'Yes' } },
        questions,
      ).ok,
    ).toBe(false);
  });
  it('rejects an answer that is not one of the options', () => {
    expect(
      validateSubmission(
        { name: 'A', email: 'a@b.co', consent: true, answers: { a: 'Hack' } },
        questions,
      ).ok,
    ).toBe(false);
  });
  it('accepts a good submission', () => {
    expect(
      validateSubmission(
        { name: ' A ', email: 'a@b.co', consent: true, answers: { a: 'Yes' } },
        questions,
      ),
    ).toEqual({
      ok: true,
      name: 'A',
      email: 'a@b.co',
      answers: { a: 'Yes' },
    });
  });
});

describe('toPublic and splitList', () => {
  it('never exposes the accepted answers', () => {
    const p = toPublic({ intro: 'i', consentText: 'c', questions: [q('a', ['Yes'])] });
    expect(JSON.stringify(p)).not.toContain('accept');
  });
  it('splits comma lists', () => {
    expect(splitList(' Weekly, Daily ,, ')).toEqual(['Weekly', 'Daily']);
  });
});
