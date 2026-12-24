import type {
  PlanFacts,
  ReviewKind,
  RunClaim,
  ReviewQuote,
  RunOptions,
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

/** The steps of a run. The stop for tickets comes last, and only when it was asked for. */
export const stepsFor = (o: RunOptions): StepKind[] =>
  o.tickets ? [...PREPARE_FINDINGS_STEPS, 'review_tickets'] : PREPARE_FINDINGS_STEPS;

/** Tickets one decision may create. */
export const MAX_TICKETS = 10;

/** Default spending limit of one run (decision AW4). Owners change it in Settings, R-Agent. */
export const RUN_SPEND_LIMIT_USD = 0.6;
export const SPEND_LIMIT_CHOICES = [0.3, 0.6, 1, 2, 5];

/** How much more a person allows at the limit: little for the closing steps, which cost little. */
export const moreToSpend = (kind: StepKind | undefined): number =>
  kind === 'findings' || kind === 'check' ? 0.2 : RUN_SPEND_LIMIT_USD;

/** At the limit, only the closing steps can go on without an engine. */
export const canFinishOnRules = (kind: StepKind | undefined): boolean =>
  kind === 'findings' || kind === 'check';

export const STEP_LABELS: Record<StepKind, string> = {
  access: 'Check what it may read',
  read: 'Read new interviews',
  themes: 'Group observations into themes',
  review_evidence: 'You review evidence and themes',
  insights: 'Draft insights, look for push-back',
  review_insights: 'You review insights',
  findings: 'Draft the findings page',
  check: 'Check its own work',
  review_tickets: 'You approve Linear tickets',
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
  review_tickets: 'Waiting for your approval',
};

export const isReview = (kind: StepKind): kind is ReviewKind =>
  kind === 'review_evidence' || kind === 'review_insights' || kind === 'review_tickets';

/** Steps that call an AI engine; the others run on rules or wait for a person. */
const ENGINE_STEPS: ReadonlySet<StepKind> = new Set(['read', 'themes', 'insights']);
export const usesEngine = (kind: StepKind, o: RunOptions = {}): boolean =>
  ENGINE_STEPS.has(kind) ||
  (!o.frugal && ((kind === 'findings' && !!o.intro) || (kind === 'check' && !!o.claims)));

/** Who does a step, as the plan shows it. */
export function stepEngine(kind: StepKind, engineName: string, o: RunOptions = {}): string {
  if (isReview(kind)) return 'You';
  if (!usesEngine(kind, o)) return 'Rules';
  if (kind === 'check') return 'Chorus and rules';
  return kind === 'insights' && o.chorus ? 'Chorus' : engineName;
}

/** The options a run would start with, given the switches and what the workspace has. */
export const optionsFor = (
  f: PlanFacts,
  chosen: Pick<RunOptions, 'chorus' | 'tickets'>,
): RunOptions => ({
  chorus: !!chosen.chorus && (f.deepLeft ?? 0) > 0,
  tickets: !!chosen.tickets && f.linear,
  intro: !f.free,
  claims: f.claims,
});

/** The plan, step by step: who does it, and a note. The page redraws it as switches change. */
export function planSteps(
  f: PlanFacts,
  o: RunOptions,
): { kind: StepKind; engine: string; note: string }[] {
  const already = f.readable - f.toRead;
  const leftOut = f.total - f.readable;
  const note: Record<StepKind, string> = {
    access: `${f.readable} of ${plural(f.total, 'interview')}${leftOut ? `; ${leftOut} left out` : ''}`,
    read: f.toRead
      ? `${plural(f.toRead, 'interview')} to read${already ? `; ${already} read before` : ''}`
      : 'Nothing new to read',
    themes: 'New ones join your themes, or start one',
    review_evidence: 'Nothing is kept until you tick it',
    insights: o.chorus ? 'From themes you accepted; uses 1 deep run' : 'From themes you accepted',
    review_insights: 'Doubtful ones are left unticked, with the reason',
    findings: o.intro
      ? 'Writes a short introduction; quotes stay untouched'
      : 'Accepted insights only, saved as a draft',
    check: o.claims
      ? 'Does a finding say more than its quotes?'
      : 'Evidence, counts, disagreement, personal details',
    review_tickets: 'You see the exact text before it leaves',
  };
  return stepsFor(o).map((kind) => ({
    kind,
    engine: stepEngine(kind, f.engine, o),
    note: note[kind],
  }));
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

/** Waiting for a review, or for a decision at its spending limit. */
export const needsPerson = (r: { status: RunStatus; pauseReason?: string | null }): boolean =>
  r.status === 'waiting' || (r.status === 'paused' && r.pauseReason === 'limit');

/** Runs that need a person first, then working ones, then the newest. */
export function sortRuns<
  T extends { status: RunStatus; pauseReason?: string | null; createdAt: string },
>(runs: T[]): T[] {
  const rank: Record<RunStatus, number> = {
    waiting: 0,
    failed: 1,
    paused: 1,
    working: 2,
    finished: 3,
    stopped: 3,
  };
  const of = (r: T) => (needsPerson(r) ? 0 : rank[r.status]);
  return [...runs].sort((a, b) => of(a) - of(b) || b.createdAt.localeCompare(a.createdAt));
}

type Voice = Pick<ReviewQuote, 'participant' | 'survey'>;

/** How many different people were interviewed for a set of quotes (no person: not counted). */
const peopleIn = (quotes: Voice[]): number =>
  new Set(quotes.flatMap((q) => (q.participant && !q.survey ? [q.participant] : []))).size;

/** People, with each survey answer as a voice of its own: one file holds many people. */
const voicesIn = (quotes: Voice[]): number =>
  peopleIn(quotes) + quotes.filter((q) => q.survey).length;

/** "6 quotes from 2 people and a survey". */
export function voicesLine(quotes: Voice[]): string {
  const people = peopleIn(quotes);
  const from = [
    people > 0 ? plural(people, 'person', 'people') : null,
    quotes.some((q) => q.survey) ? 'a survey' : null,
  ].filter(Boolean);
  return `${plural(quotes.length, 'quote')}${from.length ? ` from ${from.join(' and ')}` : ''}`;
}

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
  const people = voicesIn(supports);
  if (contradicts.length > 0 && voicesIn(contradicts) >= people) {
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

export const waitingCount = (
  runs: readonly { status: RunStatus; pauseReason?: string | null }[],
): number => runs.filter(needsPerson).length;

/** One line on a run in a list: what it is doing, or what it needs. */
export function runLine(run: {
  status: RunStatus;
  pauseReason?: string | null;
  studyTitle: string;
  steps: Pick<RunStep, 'kind' | 'status' | 'position'>[];
}): string {
  const step = currentStep(run.steps);
  if (run.status === 'waiting') {
    if (step?.kind === 'review_tickets') return `Approve Linear tickets from “${run.studyTitle}”`;
    return step?.kind === 'review_insights'
      ? `Review insights from “${run.studyTitle}”`
      : `Review evidence and themes from “${run.studyTitle}”`;
  }
  if (needsPerson(run)) return `Decide how “${run.studyTitle}” goes on: spending limit reached`;
  if (run.status === 'working' && step) return `${STEP_DOING[step.kind]} for “${run.studyTitle}”`;
  return `Prepare findings: ${run.studyTitle}`;
}

export const money = (usd: number): string => `$${usd.toFixed(2)}`;

/** The self-check once people have answered what it found: settled claims need no more attention. */
export function settleClaims(
  checks: SelfCheck[],
  claims: readonly RunClaim[],
): (SelfCheck & { label: string })[] {
  const open = claims.filter((c) => c.status === 'open').length;
  return checks.map((c) => {
    if (c.id !== 'claims' || claims.length === 0) return { ...c, label: CHECK_LABELS[c.id] };
    if (open === 0) {
      const detail = `You settled ${plural(claims.length, 'finding')}`;
      return { ...c, result: 'fixed', label: 'Wording checked against the quotes', detail };
    }
    const label = `${plural(open, 'finding says', 'findings say')} more than ${open === 1 ? 'its' : 'their'} quotes`;
    return { ...c, label, detail: 'Checked by Chorus' };
  });
}

export const CHECK_LABELS: Record<SelfCheck['id'], string> = {
  claims: 'No finding says more than its quotes',
  evidence: 'Every finding has a quote that may be shown',
  counts: 'Counts match the data',
  disagreement: 'Disagreement is on the page',
  personal: 'No names or contact details on the page',
};
