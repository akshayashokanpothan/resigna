import type {
  ReviewKind,
  ReviewQuote,
  RunStatus,
  RunStep,
  SelfCheck,
  StepKind,
  StepStatus,
} from '../types/run.types';

/** The fixed plan of "Prepare findings" (decision AW2: fixed first, own planner in 10c). */
export const PREPARE_FINDINGS_STEPS: StepKind[] = [
  'access',
  'read',
  'themes',
  'review_evidence',
  'insights',
  'review_insights',
  'findings',
  'check',
];

/** Default spending limit of one run (decision AW4). */
export const RUN_SPEND_LIMIT_USD = 0.6;

export const STEP_LABELS: Record<StepKind, string> = {
  access: 'Check what it may read',
  read: 'Read new interviews',
  themes: 'Group observations into themes',
  review_evidence: 'You review evidence and themes',
  insights: 'Draft insights, look for push-back',
  review_insights: 'You review insights',
  findings: 'Draft the findings page',
  check: 'Check its own work',
};

/** Shown while the step runs. */
export const STEP_DOING: Record<StepKind, string> = {
  access: 'Checking what it may read',
  read: 'Reading new interviews',
  themes: 'Grouping observations into themes',
  review_evidence: 'Waiting for your review',
  insights: 'Drafting insights and looking for push-back',
  review_insights: 'Waiting for your review',
  findings: 'Drafting the findings page',
  check: 'Checking its own work',
};

export const isReview = (kind: StepKind): kind is ReviewKind =>
  kind === 'review_evidence' || kind === 'review_insights';

/** Steps that call an AI engine; the others run on rules or wait for a person. */
const ENGINE_STEPS: ReadonlySet<StepKind> = new Set(['read', 'themes', 'insights']);
export const usesEngine = (kind: StepKind): boolean => ENGINE_STEPS.has(kind);

/** Who does a step, as the plan shows it. */
export function stepEngine(kind: StepKind, engineName: string): string {
  if (isReview(kind)) return 'You';
  return usesEngine(kind) ? engineName : 'Rules';
}

export const OPEN_STATUSES: RunStatus[] = ['working', 'waiting', 'paused'];
export const isOpen = (status: RunStatus): boolean => OPEN_STATUSES.includes(status);

const FINISHED_STEP: ReadonlySet<StepStatus> = new Set(['done', 'skipped']);

/** The step the run is on: the first that isn't finished. */
export function currentStep<T extends Pick<RunStep, 'status' | 'position'>>(
  steps: readonly T[],
): T | null {
  return (
    [...steps].sort((a, b) => a.position - b.position).find((s) => !FINISHED_STEP.has(s.status)) ??
    null
  );
}

export const stepsDone = (steps: readonly Pick<RunStep, 'status'>[]): number =>
  steps.filter((s) => FINISHED_STEP.has(s.status)).length;

export const STATUS_LABELS: Record<RunStatus, string> = {
  working: 'Working',
  waiting: 'Waiting for you',
  paused: 'Paused',
  finished: 'Finished',
  stopped: 'Stopped',
  failed: 'Needs a retry',
};

export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${n === 1 ? one : many}`;

/** Runs that need a person first, then working ones, then the newest. */
export function sortRuns<T extends { status: RunStatus; createdAt: string }>(runs: T[]): T[] {
  const rank: Record<RunStatus, number> = {
    waiting: 0,
    failed: 1,
    paused: 1,
    working: 2,
    finished: 3,
    stopped: 3,
  };
  return [...runs].sort(
    (a, b) => rank[a.status] - rank[b.status] || b.createdAt.localeCompare(a.createdAt),
  );
}

/** How many different people a set of quotes comes from (quotes with no person don't count). */
export const peopleIn = (quotes: Pick<ReviewQuote, 'participant'>[]): number =>
  new Set(quotes.map((q) => q.participant).filter(Boolean)).size;

/**
 * Why R-Agent would leave an insight out. It only proposes: the person can still tick it.
 * One voice is not a pattern, and an insight more people dispute than back is not settled.
 */
export function insightDoubt(
  insight: { supports: ReviewQuote[]; contradicts: ReviewQuote[] },
  studyPeople: number,
): string | null {
  const { supports, contradicts } = insight;
  if (supports.length === 0) return 'It has no quotes left to rest on.';
  const people = peopleIn(supports);
  if (contradicts.length > 0 && peopleIn(contradicts) >= people) {
    return 'At least as many people disagree as agree.';
  }
  if (studyPeople > 1 && people <= 1) {
    return supports.length === 1
      ? 'It rests on a single quote.'
      : `${supports.length === 2 ? 'Both' : `All ${supports.length}`} quotes come from one person.`;
  }
  return null;
}

/** What a run says about a consent status it can't read past. */
export function consentReason(status: string): string {
  if (status === 'withdrawn') return 'consent was withdrawn';
  if (status === 'limited') return 'consent is limited';
  return 'consent is not recorded yet';
}

/** The page's opening line: built from counts, so it can't claim more than the data. */
export function findingsIntro(n: {
  insights: number;
  people: number;
  interviews: number;
  study: string;
}): string {
  const from = [
    plural(n.interviews, 'interview'),
    n.people > 0 ? `with ${plural(n.people, 'person', 'people')}` : null,
  ]
    .filter(Boolean)
    .join(' ');
  return `${plural(n.insights, 'finding')} from ${from} in “${n.study}”. Every finding links to the quotes behind it.`;
}

export const disagreementLine = (quotes: number): string =>
  `Not everyone agrees: ${plural(quotes, 'quote pushes', 'quotes push')} back on the finding above. Read both sides before you decide.`;

const DAY_MS = 24 * 60 * 60 * 1000;

/** What Home shows: open runs, runs that need a retry, and those that finished in the last day. */
export function runsForHome<T extends { status: RunStatus; finishedAt: string | null }>(
  runs: readonly T[],
  now: number,
): T[] {
  return runs.filter(
    (r) =>
      isOpen(r.status) ||
      ((r.status === 'failed' || r.status === 'finished') &&
        !!r.finishedAt &&
        now - Date.parse(r.finishedAt) < DAY_MS),
  );
}

export const waitingCount = (runs: readonly { status: RunStatus }[]): number =>
  runs.filter((r) => r.status === 'waiting').length;

/** One line on a run in a list: what it is doing, or what it needs. */
export function runLine(run: {
  status: RunStatus;
  studyTitle: string;
  steps: Pick<RunStep, 'kind' | 'status' | 'position'>[];
}): string {
  const step = currentStep(run.steps);
  if (run.status === 'waiting') {
    return step?.kind === 'review_insights'
      ? `Review insights from “${run.studyTitle}”`
      : `Review evidence and themes from “${run.studyTitle}”`;
  }
  if (run.status === 'working' && step) return `${STEP_DOING[step.kind]} for “${run.studyTitle}”`;
  return `Prepare findings: ${run.studyTitle}`;
}

export const money = (usd: number): string => `$${usd.toFixed(2)}`;

export const CHECK_LABELS: Record<SelfCheck['id'], string> = {
  evidence: 'Every finding has a quote that may be shown',
  counts: 'Counts match the data',
  disagreement: 'Disagreement is on the page',
  personal: 'No names or contact details on the page',
};
