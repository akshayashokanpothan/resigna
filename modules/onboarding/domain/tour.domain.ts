/**
 * Guided tour (Akshay, 20 Dec 2026): a few touchpoints per screen, pinned to real controls
 * with `data-tour="<anchor>"`. A stop whose anchor is not on the page is skipped, so a
 * workspace that has no checklist yet just shows fewer stops.
 */
export type TourStyle = 'pills' | 'spotlight';

export interface TourStop {
  id: string;
  /** Screen the stop belongs to; "seen" is remembered per screen. */
  screen: 'home' | 'project';
  /** Value of the `data-tour` attribute it points at. */
  anchor: string;
  /** Short pill label, at most 28 characters. */
  label: string;
  title: string;
  body: string;
}

export const TOUR_STOPS: TourStop[] = [
  {
    id: 'home-guide',
    screen: 'home',
    anchor: 'home-guide',
    label: 'Your 7-step guide',
    title: 'Getting started lives here',
    body: 'Seven steps from a first project to a findings page. Steps tick off by themselves as you work.',
  },
  {
    id: 'home-doit',
    screen: 'home',
    anchor: 'home-doit',
    label: 'Do it opens the screen',
    title: 'One click to the right place',
    body: 'Do it takes you straight to the screen where that step happens.',
  },
  {
    id: 'home-next',
    screen: 'home',
    anchor: 'home-next',
    label: 'Always shows what is next',
    title: 'Your next step',
    body: 'This chip always says what to do next, and goes there.',
  },
  {
    id: 'home-ask',
    screen: 'home',
    anchor: 'home-ask',
    label: 'Ask, see the quotes',
    title: 'Ask R-Agent',
    body: 'Ask about your research. Every answer shows the quotes it came from.',
  },
  {
    id: 'home-needs',
    screen: 'home',
    anchor: 'home-needs',
    label: 'What needs you',
    title: 'Needs you',
    body: 'Next steps and new patterns, gaps and contradictions found in your research wait here.',
  },
  {
    id: 'sources-add',
    screen: 'project',
    anchor: 'sources-add',
    label: 'Paste, upload, or import',
    title: 'Add a source',
    body: 'Paste or upload an interview, import a meeting, or bring in a survey. Then run Find evidence to pull out the quotes.',
  },
  {
    id: 'evidence-find',
    screen: 'project',
    anchor: 'evidence-find',
    label: 'Find the quotes that matter',
    title: 'Find evidence',
    body: 'Suggests quotes from the source for you to accept or dismiss. Nothing is added without you.',
  },
];

export function tourScreen(pathname: string): TourStop['screen'] | null {
  if (pathname === '/overview') return 'home';
  if (pathname.startsWith('/projects/')) return 'project';
  return null;
}

export function stopsForScreen(screen: TourStop['screen'] | null): TourStop[] {
  return screen ? TOUR_STOPS.filter((s) => s.screen === screen) : [];
}
