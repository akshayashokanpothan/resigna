import { describe, expect, it } from 'vitest';
import type { ProjectOverview } from '@/modules/knowledge';
import { buildFirstRunSteps, firstRunProgress, nextFirstRunStep } from './first-run.domain';

const project = (over: Partial<ProjectOverview> = {}): ProjectOverview => ({
  projectId: 'p1',
  projectName: 'Clinic app',
  updatedAt: '2026-12-01T00:00:00Z',
  studies: 0,
  sources: 0,
  sourcesWithoutQuotes: 0,
  quotes: 0,
  participants: 0,
  observations: 0,
  unsortedObservations: 0,
  themes: 0,
  themesWithoutInsights: 0,
  insights: 0,
  draftInsights: 0,
  openPatterns: 0,
  openGaps: 0,
  openContradictions: 0,
  ...over,
});

describe('first-run checklist', () => {
  it('starts at "Create a project" for an empty workspace', () => {
    const steps = buildFirstRunSteps({ projects: [], outputs: 0 });
    expect(steps).toHaveLength(7);
    expect(firstRunProgress(steps)).toEqual({ done: 0, total: 7, complete: false });
    const next = nextFirstRunStep(steps);
    expect(next?.id).toBe('project');
    expect(next?.href).toBeNull();
  });

  it('derives progress from data and points at the next step', () => {
    const steps = buildFirstRunSteps({
      projects: [project({ studies: 1, sources: 1 })],
      outputs: 0,
    });
    expect(steps.filter((s) => s.done).map((s) => s.id)).toEqual(['project', 'study', 'source']);
    const next = nextFirstRunStep(steps);
    expect(next?.id).toBe('evidence');
    expect(next?.href).toBe('/projects/p1?tab=sources');
  });

  it('sends each step to the project that is ready for it', () => {
    const steps = buildFirstRunSteps({
      projects: [
        project({ projectId: 'new' }),
        project({ projectId: 'ready', studies: 1, sources: 1, quotes: 3, themes: 0 }),
      ],
      outputs: 0,
    });
    expect(steps.find((s) => s.id === 'themes')?.href).toBe('/projects/ready?tab=themes');
  });

  it('is complete once every step is done, with no plan involved', () => {
    const steps = buildFirstRunSteps({
      projects: [project({ studies: 1, sources: 1, quotes: 2, themes: 1, insights: 1 })],
      outputs: 1,
    });
    expect(firstRunProgress(steps).complete).toBe(true);
    expect(nextFirstRunStep(steps)).toBeNull();
  });
});
