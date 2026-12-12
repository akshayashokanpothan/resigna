/**
 * Study planner types (Phase 9a). Mirrors supabase/migrations/0042_study_plans.sql.
 * A plan belongs to one study: how to run it, and the guide to run it with.
 */

export const PLAN_METHODS = ['interview', 'survey', 'usability_test'] as const;
export type PlanMethod = (typeof PLAN_METHODS)[number];

export const QUESTION_KINDS = ['open', 'scale', 'choice', 'task'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export interface GuideQuestion {
  id: string;
  text: string;
  kind: QuestionKind;
  /** Follow-ups to ask if the answer is thin (interview, usability test). */
  probes: string[];
  /** Answers to pick from (scale and choice questions). */
  options: string[];
  /** The research question this one helps answer, in its own words; null for housekeeping. */
  forQuestion: string | null;
}

export interface GuideSection {
  id: string;
  title: string;
  minutes: number;
  questions: GuideQuestion[];
}

export interface Guide {
  sections: GuideSection[];
}

export type GuideOrigin = 'basic' | 'ai' | 'human';

export interface StudyPlan {
  id: string;
  projectId: string;
  studyId: string;
  method: PlanMethod;
  participantGroups: string[];
  /** A person's own target; null = use the recommended number. */
  sampleSize: number | null;
  marginPct: number;
  sessionMinutes: number;
  sessionsPerWeek: number;
  recruitDays: number;
  analysisDays: number;
  guide: Guide;
  guideOrigin: GuideOrigin | null;
  guideEngine: string | null;
  guideUpdatedAt: string | null;
  updatedAt: string;
}

/** What the planner form edits. */
export type PlanDraft = Omit<StudyPlan, 'id' | 'projectId' | 'studyId' | 'updatedAt'>;

/** A guide draft as the AI route returns it (modules/ai/server/study-guide.server.ts). */
export interface StudyGuideResult {
  runId: string;
  costUsd: number;
  /** The engine's name as people see it (Resigna Basic, Motif, Chorus). */
  engine: string;
  origin: GuideOrigin;
  /** Questions left out because they touched an off-limits topic. */
  removed: number;
  guide: Guide;
}
