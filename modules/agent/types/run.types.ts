import type { TicketStage } from '@/modules/actions';

/** R-Agent runs (Phases 10a and 10b, migrations 0059 and 0060). */

export type RunGoal = 'prepare_findings';

export type RunStatus = 'working' | 'waiting' | 'paused' | 'finished' | 'stopped' | 'failed';

export type StepKind =
  | 'access'
  | 'read'
  | 'themes'
  | 'review_evidence'
  | 'insights'
  | 'review_insights'
  | 'findings'
  | 'check'
  | 'review_tickets';

export type ReviewKind = Extract<
  StepKind,
  'review_evidence' | 'review_insights' | 'review_tickets'
>;

/** What was settled when the run started. Runs from before 10b have none of it. */
export interface RunOptions {
  /** Draft insights with Chorus, which uses one deep run. */
  chorus?: boolean;
  /** Stop at the end to offer Linear tickets. */
  tickets?: boolean;
  /** The everyday engine writes the findings introduction. */
  intro?: boolean;
  /** Chorus checks whether a finding says more than its quotes. */
  claims?: boolean;
  /** Set at the spending limit: finish on rules, without another engine call. */
  frugal?: boolean;
}

/** What a person can do with a run. `finish` goes on from the spending limit with rules only. */
export type RunAction = 'pause' | 'resume' | 'finish' | 'stop' | 'retry';

/** A finding whose words go further than its quotes, and what a person did about it. */
export interface RunClaim {
  insightId: string;
  statement: string;
  why: string;
  suggestion: string;
  /** The quotes it was read against. */
  quoteIds: string[];
  status: 'open' | 'used' | 'kept';
}

export type StepStatus = 'todo' | 'running' | 'waiting' | 'done' | 'skipped' | 'failed';

export interface RunStep {
  position: number;
  kind: StepKind;
  status: StepStatus;
  /** Who does it, as shown: an engine name, "Rules" or "You". */
  engine: string;
  detail: string | null;
}

export interface RunEvent {
  id: number;
  title: string;
  detail: string | null;
  /** Set when a person did it. */
  userId: string | null;
  createdAt: string;
}

/** An interview the run could not read, and why. */
export interface LeftOut {
  title: string;
  reason: string;
}

export interface SelfCheck {
  id: 'claims' | 'evidence' | 'counts' | 'disagreement' | 'personal';
  result: 'ok' | 'fixed' | 'attention' | 'skipped';
  detail: string;
}

/** What the finished screen shows. Counts and check results only, never research text. */
export interface RunSummary {
  leftOut?: LeftOut[];
  quotes?: number;
  observations?: number;
  themes?: number;
  insights?: number;
  keptObservations?: number;
  leftObservations?: number;
  keptInsights?: number;
  leftInsights?: number;
  /** Tickets made at the last stop (insight_tickets ids). */
  ticketIds?: string[];
  leftTickets?: number;
  page?: { title: string; insights: number; quotes: number; people: number; interviews: number };
  checks?: SelfCheck[];
}

export interface AgentRun {
  id: string;
  projectId: string;
  projectName: string;
  studyId: string;
  studyTitle: string;
  goal: RunGoal;
  status: RunStatus;
  pauseReason: 'person' | 'limit' | null;
  runner: 'inngest' | 'inline';
  spendLimitUsd: number;
  spentUsd: number;
  findingsPageId: string | null;
  options: RunOptions;
  claims: RunClaim[];
  summary: RunSummary;
  errorMessage: string | null;
  startedBy: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
  steps: RunStep[];
}

export interface RunDetail extends AgentRun {
  events: RunEvent[];
}

/** What the workspace has used this month, and what it may use. */
export interface MonthUse {
  spentUsd: number;
  capUsd: number;
  deepUsed: number;
  /** null: the plan has no deep runs. */
  deepLimit: number | null;
}

/** What a run would do for a study, worked out before it starts. */
export interface RunPlan {
  projectId: string;
  studyId: string;
  studyTitle: string;
  facts: PlanFacts;
  /** What the switches start on. */
  defaults: Required<Pick<RunOptions, 'chorus' | 'tickets'>>;
  month: MonthUse;
  leftOut: LeftOut[];
  spendLimitUsd: number;
  /** True when the run keeps going after the page is closed. */
  background: boolean;
  /** Why it can't start now, in plain words; null when it can. */
  blocked: string | null;
  /** A run already open on this study. */
  openRunId: string | null;
}

/** What the steps of a plan are worked out from, together with the switches. */
export interface PlanFacts {
  engine: string;
  /** Free engines cost nothing, so no limit is shown. */
  free: boolean;
  readable: number;
  total: number;
  toRead: number;
  /** Deep runs left; null when Chorus is not part of this workspace. */
  deepLeft: number | null;
  /** Chorus checks the wording of findings (Atlas, unless switched off). */
  claims: boolean;
  /** The person has a working Linear connection. */
  linear: boolean;
}

export interface ReviewQuote {
  id: string;
  text: string;
  /** The participant's code, never a name. */
  participant: string | null;
  source: string;
  sourceId: string;
  /** From a survey file, which holds many people's answers whoever it is filed under. */
  survey?: boolean;
}

export interface ReviewObservation {
  id: string;
  text: string;
  why: string | null;
  quotes: ReviewQuote[];
  /** Accepted before this review: only its place in a theme is new. */
  accepted: boolean;
}

/** New observations, grouped the way the run suggests. */
export interface ReviewGroup {
  /** null: observations it did not group. */
  themeId: string | null;
  name: string;
  /** new: a theme it suggests. existing: joins one of yours. */
  kind: 'new' | 'existing' | 'none';
  why: string | null;
  observations: ReviewObservation[];
}

export interface EvidenceReviewData {
  kind: 'review_evidence';
  groups: ReviewGroup[];
}

export interface ReviewInsight {
  id: string;
  statement: string;
  confidence: string | null;
  basis: string | null;
  supports: ReviewQuote[];
  contradicts: ReviewQuote[];
  /** "6 quotes from 2 people and a survey". */
  voices: string;
  /** Why R-Agent would leave it out; null when it stands behind it. */
  doubt: string | null;
  /** A draft that was already waiting before this run. */
  earlier: boolean;
}

export interface InsightReviewData {
  kind: 'review_insights';
  insights: ReviewInsight[];
  /** People who took part in the study's interviews that can be read. */
  people: number;
}

/** A ticket a run made, as the result shows it. */
export interface RunTicket {
  id: string;
  identifier: string | null;
  title: string;
  url: string;
  stage: TicketStage;
}

export interface TicketText {
  title: string;
  /** Markdown, exactly as Linear gets it. */
  body: string;
}

export interface ReviewTicket {
  insightId: string;
  statement: string;
  confidence: string | null;
  quotes: number;
  contradicting: number;
  plain: TicketText;
  /** null when no quote may leave Resigna. */
  withQuotes: TicketText | null;
}

export interface TicketReviewData {
  kind: 'review_tickets';
  tickets: ReviewTicket[];
}

export type ReviewData = EvidenceReviewData | InsightReviewData | TicketReviewData;

export type ReviewDecision =
  | { kind: 'review_evidence'; themeIds: string[]; observationIds: string[] }
  | { kind: 'review_insights'; insightIds: string[] }
  | {
      kind: 'review_tickets';
      teamId: string;
      includeQuotes: boolean;
      /** The text the person saw, so nothing else can be sent. */
      tickets: ({ insightId: string } & TicketText)[];
    };
