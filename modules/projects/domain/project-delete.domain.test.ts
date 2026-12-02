import { describe, expect, it } from 'vitest';
import {
  daysUntilPurge,
  deletePhraseMatches,
  projectDeletePhrase,
  summaryLines,
  type ProjectDeleteSummary,
} from './project-delete.domain';

describe('deletePhraseMatches', () => {
  const name = 'Mentors - LMS';

  it('accepts the exact phrase', () => {
    expect(deletePhraseMatches('Delete Mentors - LMS', name)).toBe(true);
    expect(projectDeletePhrase(name)).toBe('Delete Mentors - LMS');
  });

  it('ignores spaces around the phrase and between the two parts', () => {
    expect(deletePhraseMatches('  Delete   Mentors - LMS  ', name)).toBe(true);
    expect(deletePhraseMatches('Delete\tMentors - LMS', name)).toBe(true);
  });

  it('accepts "delete" in any case', () => {
    expect(deletePhraseMatches('delete Mentors - LMS', name)).toBe(true);
    expect(deletePhraseMatches('DELETE Mentors - LMS', name)).toBe(true);
  });

  it('needs the project name exactly', () => {
    expect(deletePhraseMatches('Delete mentors - lms', name)).toBe(false);
    expect(deletePhraseMatches('Delete Mentors - LM', name)).toBe(false);
    expect(deletePhraseMatches('Delete Mentors  - LMS', name)).toBe(false);
    expect(deletePhraseMatches('Delete Mentors - LMS!', name)).toBe(false);
  });

  it('refuses a missing word, a missing space or an empty box', () => {
    expect(deletePhraseMatches('Mentors - LMS', name)).toBe(false);
    expect(deletePhraseMatches('DeleteMentors - LMS', name)).toBe(false);
    expect(deletePhraseMatches('Delete', name)).toBe(false);
    expect(deletePhraseMatches('', name)).toBe(false);
    expect(deletePhraseMatches('Delete ', '')).toBe(false);
  });
});

describe('summaryLines', () => {
  it('lists only what the project has, with singular and plural', () => {
    const summary: ProjectDeleteSummary = {
      canDelete: true,
      isArchived: true,
      trashDays: 30,
      studies: 1,
      sources: 3,
      files: 0,
      participants: 0,
      quotes: 1240,
      observations: 0,
      themes: 2,
      insights: 0,
      opportunities: 0,
      artifacts: 1,
    };
    expect(summaryLines(summary)).toEqual([
      '1 study',
      '3 sources',
      '1,240 quotes',
      '2 themes',
      '1 design output',
    ]);
  });
});

describe('daysUntilPurge', () => {
  it('rounds up to whole days and never goes below zero', () => {
    const now = new Date('2026-12-02T12:00:00Z');
    expect(daysUntilPurge('2027-01-01T12:00:00Z', now)).toBe(30);
    expect(daysUntilPurge('2026-12-02T13:00:00Z', now)).toBe(1);
    expect(daysUntilPurge('2026-12-01T12:00:00Z', now)).toBe(0);
  });
});
