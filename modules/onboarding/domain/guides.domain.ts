import { ROUTES } from '@/shared/constants/routes';

/**
 * "How to use" guides (Akshay, 20 Dec 2026). Plain data: adding a guide needs no UI work.
 * Engine names are the user-facing ones only (Resigna Basic, Motif, Chorus).
 */
export type GuideStage = 'Collect' | 'Organize' | 'Analyze' | 'Understand' | 'Act';

export const GUIDE_STAGES: GuideStage[] = ['Collect', 'Organize', 'Analyze', 'Understand', 'Act'];

export interface Guide {
  id: string;
  stage: GuideStage;
  title: string;
  summary: string;
  minutes: number;
  keywords: string[];
  steps: string[];
  /** Where "Take me there" goes. */
  route: string;
  /** Screen whose touchpoints "Show me on the page" turns on, when it has any. */
  tour?: 'home' | 'project';
}

export const GUIDES: Guide[] = [
  {
    id: 'add-sources',
    stage: 'Collect',
    title: 'Add sources',
    summary: 'Paste, upload, transcribe or import a meeting.',
    minutes: 2,
    keywords: ['interview', 'transcript', 'upload', 'paste', 'meeting', 'survey', 'csv', 'audio'],
    steps: [
      'Open a project and go to Sources. Create a study first if there is none.',
      'Choose Add source, then paste text, upload a file, import a survey CSV or pick a meeting.',
      'Audio can be transcribed on your device. The free plan includes 120 minutes a month.',
    ],
    route: ROUTES.projects,
    tour: 'project',
  },
  {
    id: 'find-evidence',
    stage: 'Organize',
    title: 'Find the evidence',
    summary: 'Pull out the quotes that matter and accept the good ones.',
    minutes: 2,
    keywords: ['quotes', 'evidence', 'extract', 'accept', 'observations', 'tags'],
    steps: [
      'Open a source and choose Find evidence.',
      'Review each suggested quote. Accept the good ones and dismiss the rest.',
      'Accepted quotes keep a link back to the exact place in the source.',
    ],
    route: ROUTES.projects,
    tour: 'project',
  },
  {
    id: 'themes',
    stage: 'Analyze',
    title: 'Themes and patterns',
    summary: 'Group quotes by meaning and sort new observations.',
    minutes: 2,
    keywords: ['themes', 'patterns', 'cluster', 'group', 'sort', 'affinity'],
    steps: [
      'Open a project and choose Themes.',
      'Run Find themes. Resigna Basic groups by words, Motif by meaning.',
      'Accept or dismiss each suggestion. Use Sort new observations to file new quotes into themes.',
    ],
    route: ROUTES.projects,
  },
  {
    id: 'insights',
    stage: 'Understand',
    title: 'Draft an insight',
    summary: 'Turn a theme into a claim that links to its evidence.',
    minutes: 2,
    keywords: ['insight', 'claim', 'confidence', 'evidence', 'draft'],
    steps: [
      'From a theme, choose Draft insight.',
      'Check the quotes listed under it. More sources raise the confidence.',
      'Accept the insight when you agree with it.',
    ],
    route: ROUTES.projects,
  },
  {
    id: 'ask-r-agent',
    stage: 'Understand',
    title: 'Ask R-Agent',
    summary: 'Answers drawn only from your research, with the quotes shown.',
    minutes: 1,
    keywords: ['ask', 'question', 'agent', 'search', 'answer'],
    steps: [
      'Type a question on Home or open R-Agent in the sidebar.',
      'Optionally limit it to one project.',
      'Open any quote in the answer to see where it came from.',
    ],
    route: ROUTES.agent(),
    tour: 'home',
  },
  {
    id: 'findings',
    stage: 'Act',
    title: 'Share findings',
    summary: 'Publish an evidence-backed findings page for your team.',
    minutes: 2,
    keywords: ['share', 'findings', 'export', 'report', 'link', 'stakeholder'],
    steps: [
      'Open a project and choose Findings.',
      'Pick the insights to include and create the page.',
      'Share the link or export it. Every claim keeps its quotes.',
    ],
    route: ROUTES.projects,
  },
  {
    id: 'engines',
    stage: 'Understand',
    title: 'AI engines',
    summary: 'What Resigna Basic, Motif and Chorus each do.',
    minutes: 1,
    keywords: ['ai', 'engine', 'basic', 'motif', 'chorus', 'plan', 'consent'],
    steps: [
      'Resigna Basic is rule-based and free. It matches words and costs nothing to run.',
      'Motif reads for meaning. It is on by choice for each workspace, with consent.',
      'Chorus is the deepest engine, included with Atlas. Nothing is gated by the tour.',
    ],
    route: ROUTES.settingsSection('ai'),
  },
  {
    id: 'team',
    stage: 'Act',
    title: 'Team and sharing',
    summary: 'Invite teammates, choose roles and add guests.',
    minutes: 1,
    keywords: ['team', 'invite', 'roles', 'guest', 'members', 'viewer'],
    steps: [
      'Open Settings, then Team.',
      'Invite people by email and choose what each person can do.',
      'Viewers are free. Editor guests on a project count as seats.',
    ],
    route: ROUTES.settingsSection('members'),
  },
];

const norm = (text: string) => text.toLowerCase().trim();

/** Guides matching a search and an optional stage. Every search word must match somewhere. */
export function searchGuides(query: string, stage: GuideStage | null = null): Guide[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  return GUIDES.filter((g) => {
    if (stage && g.stage !== stage) return false;
    const hay = norm([g.title, g.summary, g.stage, ...g.keywords, ...g.steps].join(' '));
    return words.every((w) => hay.includes(w));
  });
}
