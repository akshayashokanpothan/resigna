import { describe, expect, it } from 'vitest';
import { extractObservations } from '../providers/rules/rules.provider';
import { extractObservationsV2 } from './extract-observations.v2';

const evidence = [
  {
    id: '7f0a5c1e-8f8e-4c7e-9a10-2f2f8d6c1b11',
    participant: 'P01',
    text: 'The shipping cost surprised me at checkout and it is too expensive.',
  },
  {
    id: '8a1b6d2f-9a9f-4d8f-8b21-3a3a9e7d2c22',
    participant: 'P02',
    text: 'The shipping cost was too expensive, I almost left at checkout.',
  },
];
const base = { studyGoal: null, researchQuestions: [], existing: [], evidence };
const brief = {
  questions: ['Why do shoppers abandon checkout?', 'Who signs off on purchases?'],
  decision: 'Whether to rebuild checkout',
  goal: null,
  hypotheses: [{ id: 'h1', text: 'Shipping costs surprise people' }],
};

describe('extract-observations v2 with a project brief', () => {
  it('works without a brief and leaves it out of the prompt', () => {
    expect(extractObservationsV2.buildPrompt(base)).not.toContain('Project brief');
  });

  it('puts the brief in the prompt as context, apart from the evidence', () => {
    const input = { ...base, brief };
    expect(extractObservationsV2.input.safeParse(input).success).toBe(true);
    const prompt = extractObservationsV2.buildPrompt(input);
    expect(prompt).toContain('Project brief (context only, not evidence)');
    expect(prompt).toContain('Q1. Why do shoppers abandon checkout?');
    expect(prompt).toContain('h1. Shipping costs surprise people');
    expect(prompt.indexOf('Project brief')).toBeLessThan(prompt.indexOf('Evidence:'));
    // The brief gets no evidence ref: it can't be cited.
    expect(extractObservationsV2.evidenceIds(input)).toEqual(evidence.map((e) => e.id));
  });

  it('Resigna Basic marks relevance by shared words and never claims supports or contradicts', () => {
    const out = extractObservations({ ...base, brief });
    expect(out.observations.length).toBeGreaterThan(0);
    for (const o of out.observations) {
      expect(['Q1', 'Q2', 'outside']).toContain(o.relevantTo);
      expect(o.hypothesis).toBeUndefined();
    }
  });

  it('adds no relevance when there is no brief', () => {
    for (const o of extractObservations(base).observations) {
      expect(o.relevantTo).toBeUndefined();
    }
  });
});
