export const GOAL_TYPES = [
  'explore',
  'validate',
  'usability',
  'satisfaction',
  'segment',
  'other',
] as const;
export type GoalType = (typeof GOAL_TYPES)[number];

export const BRIEF_METHODS = [
  'interviews',
  'survey',
  'usability_test',
  'field_study',
  'diary_study',
  'analytics',
] as const;
export type BriefMethod = (typeof BRIEF_METHODS)[number];

export interface Hypothesis {
  id: string;
  text: string;
}

/** The project brief. Every field is optional: an empty brief behaves like no brief. */
export interface ProjectBrief {
  projectId: string;
  researchQuestions: string[];
  decision: string;
  decisionOwner: string;
  goalType: GoalType | null;
  goal: string;
  methods: BriefMethod[];
  participantGroups: string[];
  timing: string;
  hypotheses: Hypothesis[];
  offLimits: string[];
  background: string;
  updatedAt: string | null;
}

/** What the brief form edits (no ids or timestamps). */
export type BriefDraft = Omit<ProjectBrief, 'projectId' | 'updatedAt'>;
