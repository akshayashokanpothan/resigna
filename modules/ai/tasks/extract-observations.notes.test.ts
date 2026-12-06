import { describe, expect, it } from 'vitest';
import { extractObservationsV2 } from './extract-observations.v2';

const base = {
  studyGoal: null,
  researchQuestions: [],
  existing: [],
  evidence: [{ id: '7f0a5c1e-8f8e-4c7e-9a10-2f2f8d6c1b11', participant: 'P01', text: 'Too high.' }],
};

describe('extract-observations v2 researcher notes', () => {
  it('accepts input without notes and leaves them out of the prompt', () => {
    expect(extractObservationsV2.input.safeParse(base).success).toBe(true);
    expect(extractObservationsV2.buildPrompt(base)).not.toContain('Researcher notes');
  });

  it('puts notes in the prompt as context, apart from the evidence', () => {
    const input = {
      ...base,
      notes: [
        { at: '12:40', text: 'seemed unsure' },
        { at: null, text: 'calm overall' },
      ],
    };
    expect(extractObservationsV2.input.safeParse(input).success).toBe(true);
    const prompt = extractObservationsV2.buildPrompt(input);
    expect(prompt).toContain('Researcher notes (context only, not evidence)');
    expect(prompt).toContain('- [12:40] seemed unsure');
    expect(prompt.indexOf('Researcher notes')).toBeLessThan(prompt.indexOf('Evidence:'));
    // Notes get no E-ref, so they cannot be cited.
    expect(extractObservationsV2.evidenceIds(input)).toEqual([base.evidence[0]!.id]);
  });
});
