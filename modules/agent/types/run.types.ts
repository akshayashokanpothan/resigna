/** R-Agent runs (Phase 10a, migration 0059). */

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
  | 'check';

export type ReviewKind = Extract<StepKind, 'review_evidence' | 'review_insights'>;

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
  id: 'evidence' | 'counts' | 'disagreement' | 'personal';
  result: 'ok' | 'fixed' | 'attention';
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

/** What a run would do for a study, worked out before it starts. */
export interface RunPlan {
  projectId: string;
  studyId: string;
  studyTitle: string;
  steps: { kind: StepKind; engine: string; note: string }[];
  /** Interviews it may read, out of all in the study. */
  readable: number;
  total: number;
  toRead: number;
  leftOut: LeftOut[];
  spendLimitUsd: number;
  engine: string;
  /** Free engines cost nothing, so no limit is shown. */
  free: boolean;
  /** True when the run keeps going after the page is closed. */
  background: boolean;
  /** Why it can't start now, in plain words; null when it can. */
  blocked: string | null;
  /** A run already open on this study. */
  openRunId: string | null;
}

export interface ReviewQuote {
  id: string;
  text: string;
  /** The participant's code, never a name. */
  participant: string | null;
  source: string;
  sourceId: string;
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
  people: number;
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

export type ReviewData = EvidenceReviewData | InsightReviewData;

export type ReviewDecision =
  | { kind: 'review_evidence'; themeIds: string[]; observationIds: string[] }
  | { kind: 'review_insights'; insightIds: string[] };
