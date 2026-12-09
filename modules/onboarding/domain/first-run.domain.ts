import { ROUTES } from '@/shared/constants/routes';
import type { ProjectOverview } from '@/modules/knowledge';

export type FirstRunStepId =
  'project' | 'study' | 'source' | 'evidence' | 'themes' | 'insight' | 'share';

export interface FirstRunStep {
  id: FirstRunStepId;
  title: string;
  description: string;
  /** Label of the "Do it" button. */
  action: string;
  done: boolean;
  /** Where "Do it" goes; null means it opens the create-project dialog. */
  href: string | null;
}

/** What the checklist reads: per-project counts and how many outputs were made. */
export interface FirstRunInput {
  projects: ProjectOverview[];
  /** Findings pages plus design outputs (personas, maps, reports) in the workspace. */
  outputs: number;
}

const sum = (projects: ProjectOverview[], pick: (p: ProjectOverview) => number) =>
  projects.reduce((t, p) => t + pick(p), 0);

/**
 * The seven steps from a first project to something you can share, all
 * derived from data (never stored, never tied to a plan). Each "Do it" link
 * points at the project that is ready for that step, else the newest one.
 */
export function buildFirstRunSteps({ projects, outputs }: FirstRunInput): FirstRunStep[] {
  const pick = (ready: (p: ProjectOverview) => boolean) => projects.find(ready) ?? projects[0];
  const go = (p: ProjectOverview | undefined, tab: Parameters<typeof ROUTES.project>[1]) =>
    p ? ROUTES.project(p.projectId, tab) : ROUTES.projects;

  return [
    {
      id: 'project',
      title: 'Create a project',
      description: 'One project holds the research for one question.',
      action: 'Create project',
      done: projects.length > 0,
      href: null,
    },
    {
      id: 'study',
      title: 'Add a study',
      description: 'A study is one round of research, like “Interviews, March”.',
      action: 'Add study',
      done: sum(projects, (p) => p.studies) > 0,
      href: go(
        pick((p) => p.studies === 0),
        'studies',
      ),
    },
    {
      id: 'source',
      title: 'Add a first source',
      description: 'Paste or upload an interview, a transcript or notes.',
      action: 'Add source',
      done: sum(projects, (p) => p.sources) > 0,
      href: go(
        pick((p) => p.studies > 0 && p.sources === 0),
        'sources',
      ),
    },
    {
      id: 'evidence',
      title: 'Find the evidence',
      description: 'Pull out the quotes that matter and accept the good ones.',
      action: 'Find evidence',
      done: sum(projects, (p) => p.quotes) > 0,
      href: go(
        pick((p) => p.sources > 0 && p.quotes === 0),
        'sources',
      ),
    },
    {
      id: 'themes',
      title: 'Group it into themes',
      description: 'Sort observations into themes, or let the suggestions do the first pass.',
      action: 'Open themes',
      done: sum(projects, (p) => p.themes) > 0,
      href: go(
        pick((p) => p.quotes > 0 && p.themes === 0),
        'themes',
      ),
    },
    {
      id: 'insight',
      title: 'Draft an insight',
      description: 'Turn a theme into a finding that links back to its quotes.',
      action: 'Draft insight',
      done: sum(projects, (p) => p.insights) > 0,
      href: go(
        pick((p) => p.themes > 0 && p.insights === 0),
        'insights',
      ),
    },
    {
      id: 'share',
      title: 'Share or export it',
      description: 'Publish a Findings page or make an output you can export.',
      action: 'Make a findings page',
      done: outputs > 0,
      href: go(
        pick((p) => p.insights > 0),
        'findings',
      ),
    },
  ];
}

export function firstRunProgress(steps: FirstRunStep[]) {
  const done = steps.filter((s) => s.done).length;
  return { done, total: steps.length, complete: done === steps.length };
}

/** The first step still to do: what the "Next step" chip points at. */
export function nextFirstRunStep(steps: FirstRunStep[]): FirstRunStep | null {
  return steps.find((s) => !s.done) ?? null;
}
