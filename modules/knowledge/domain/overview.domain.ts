import { ROUTES } from '@/shared/constants/routes';
import type { ProjectOverview } from '../types/knowledge.types';

export interface NextStep {
  id: string;
  projectId: string;
  text: string;
  href: string;
}

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/**
 * Suggested next steps for the Overview page, from each project's counts:
 * cards to review first, then the next stage of work that has something
 * waiting (quotes to find, observations to sort, insights to draft or review).
 * At most two per project and `limit` in all, newest projects first.
 */
export function nextSteps(projects: ProjectOverview[], limit = 6): NextStep[] {
  const steps: NextStep[] = [];
  for (const p of projects) {
    const mine: NextStep[] = [];
    const add = (id: string, text: string, href: string) =>
      mine.push({ id: `${p.projectId}:${id}`, projectId: p.projectId, text, href });
    const cards = p.openPatterns + p.openGaps + p.openContradictions;
    if (cards > 0)
      add(
        'cards',
        `Review ${n(cards, 'card')} in ${p.projectName}`,
        ROUTES.project(p.projectId, 'themes'),
      );
    if (p.studies === 0)
      add('study', `Add a study to ${p.projectName}`, ROUTES.project(p.projectId, 'studies'));
    else if (p.sources === 0)
      add(
        'source',
        `Add a first source to ${p.projectName}`,
        ROUTES.project(p.projectId, 'sources'),
      );
    if (p.sourcesWithoutQuotes > 0)
      add(
        'quotes',
        `Find evidence in ${n(p.sourcesWithoutQuotes, 'source')} in ${p.projectName}`,
        ROUTES.project(p.projectId, 'sources'),
      );
    if (p.unsortedObservations > 0)
      add(
        'sort',
        `Sort ${n(p.unsortedObservations, 'observation')} into themes in ${p.projectName}`,
        ROUTES.project(p.projectId, 'themes'),
      );
    if (p.themesWithoutInsights > 0)
      add(
        'draft',
        `Draft insights from ${n(p.themesWithoutInsights, 'theme')} in ${p.projectName}`,
        ROUTES.project(p.projectId, 'insights'),
      );
    if (p.draftInsights > 0)
      add(
        'review',
        `Review ${n(p.draftInsights, 'draft insight')} in ${p.projectName}`,
        ROUTES.project(p.projectId, 'insights'),
      );
    steps.push(...mine.slice(0, 2));
  }
  return steps.slice(0, limit);
}

/** Totals across projects for the stat tiles. */
export function overviewTotals(projects: ProjectOverview[]) {
  const sum = (k: keyof ProjectOverview) =>
    projects.reduce((t, p) => t + (typeof p[k] === 'number' ? (p[k] as number) : 0), 0);
  return {
    projects: projects.length,
    sources: sum('sources'),
    quotes: sum('quotes'),
    themes: sum('themes'),
    insights: sum('insights'),
    cards: sum('openPatterns') + sum('openGaps') + sum('openContradictions'),
  };
}
