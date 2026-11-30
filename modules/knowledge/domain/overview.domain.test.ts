import { describe, expect, it } from 'vitest';
import { nextSteps, overviewTotals } from './overview.domain';
import type { ProjectOverview } from '../types/knowledge.types';

const project = (over: Partial<ProjectOverview>): ProjectOverview => ({
  projectId: 'p1',
  projectName: 'Clinic app',
  updatedAt: '2026-11-30T00:00:00Z',
  studies: 1,
  sources: 2,
  sourcesWithoutQuotes: 0,
  quotes: 5,
  participants: 2,
  observations: 4,
  unsortedObservations: 0,
  themes: 1,
  themesWithoutInsights: 0,
  insights: 1,
  draftInsights: 0,
  openPatterns: 0,
  openGaps: 0,
  openContradictions: 0,
  ...over,
});

describe('nextSteps', () => {
  it('puts cards first, then the next waiting stage, two per project', () => {
    const steps = nextSteps([
      project({
        openGaps: 1,
        openContradictions: 1,
        unsortedObservations: 3,
        themesWithoutInsights: 1,
      }),
      project({ projectId: 'p2', projectName: 'Pharmacy', studies: 0, sources: 0 }),
    ]);
    expect(steps.map((s) => s.text)).toEqual([
      'Review 2 cards in Clinic app',
      'Sort 3 observations into themes in Clinic app',
      'Add a study to Pharmacy',
    ]);
    expect(steps[0]!.href).toBe('/projects/p1?tab=themes');
  });

  it('says nothing when nothing is waiting', () => {
    expect(nextSteps([project({})])).toEqual([]);
  });
});

describe('overviewTotals', () => {
  it('adds up projects', () => {
    expect(overviewTotals([project({ openPatterns: 2 }), project({ quotes: 1 })])).toEqual({
      projects: 2,
      sources: 4,
      quotes: 6,
      themes: 2,
      insights: 2,
      cards: 2,
    });
  });
});
