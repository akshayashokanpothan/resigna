import { describe, expect, it } from 'vitest';
import {
  intentOf,
  mergeResults,
  projectNamed,
  searchLead,
  searchWords,
  stem,
  wordsAsWritten,
} from './agent.domain';

const empty = { themes: [], insights: [], quotes: [] };
const quote = (id: string, projectId = 'p1') => ({
  kind: 'quote' as const,
  id,
  projectId,
  sourceId: 's1',
  text: 't',
  sourceTitle: 'Interview 1',
  speaker: null,
});

describe('R-Agent (Resigna Basic)', () => {
  it('turns a question into search words', () => {
    expect(stem('frustrates')).toBe('frustrat');
    expect(stem('paid')).toBe('paid');
    expect(searchWords('What frustrates freelancers about getting paid?')).toEqual([
      'frustrat',
      'freelanc',
      'paid',
    ]);
    expect(searchWords('What do people say?')).toEqual([]);
    expect(wordsAsWritten('Late reminders?', ['remind', 'late'])).toEqual(['reminders', 'late']);
  });

  it('finds the project a question names', () => {
    const projects = [{ projectName: 'Freelancer Payments' }, { projectName: 'Remote Onboarding' }];
    expect(projectNamed('Summarise remote onboarding', projects)?.projectName).toBe(
      'Remote Onboarding',
    );
    expect(projectNamed('what about invoices', projects)).toBeNull();
  });

  it('works out the kind of answer', () => {
    expect(intentOf('What should I work on next?', false)).toBe('next');
    expect(intentOf('Summarise Remote Onboarding', true)).toBe('summary');
    expect(intentOf('Summarise invoices', false)).toBe('search');
  });

  it('ranks hits by how many words they match and keeps the scope', () => {
    const found = mergeResults(
      [
        { word: 'late', results: { ...empty, quotes: [quote('a'), quote('b')] } },
        { word: 'paid', results: { ...empty, quotes: [quote('b'), quote('c', 'p2')] } },
      ],
      'p1',
    );
    expect(found.quotes.map((q) => [q.id, q.matched])).toEqual([
      ['b', ['late', 'paid']],
      ['a', ['late']],
    ]);
    expect(searchLead(['late', 'paid'], found, null, 1)).toBe(
      'In your research, 2 quotes mention “late”, “paid”.',
    );
    expect(searchLead(['xyz'], { insights: [], themes: [], quotes: [] }, 'Clinic', 0)).toMatch(
      /^Nothing in Clinic mentions “xyz” yet/,
    );
  });
});
