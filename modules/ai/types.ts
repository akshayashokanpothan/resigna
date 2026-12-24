import type { z } from 'zod/v4';

/**
 * Task-based AI interfaces (AI Implementation Plan v1.0, hook 5). Each AI
 * feature is a versioned task with typed input and output, so prompts,
 * models and evaluation are per task, and swapping provider changes no UI.
 * Phase 3 shipped the interfaces and a fake provider; Phase 4 adds Claude.
 * Schemas use zod/v4 so a provider can turn them into a JSON schema.
 */

/** Model size by job: fast extraction, balanced cards and clustering, deep drafting. */
export type ModelTier = 'fast' | 'balanced' | 'deep';

export interface AITask<I, O> {
  /** Kebab-case id, stored in ai_runs.task. */
  id: string;
  /** Bumped whenever the prompt or schema changes; stored in ai_runs.task_version. */
  version: number;
  tier: ModelTier;
  /** Runs on the deeper engine only, without using a deep run. Check hasChorus() first. */
  engine?: 'chorus';
  description: string;
  input: z.ZodType<I>;
  output: z.ZodType<O>;
  /** Stable system instructions (cached by the provider). */
  system: string;
  /** The per-run message built from validated input. */
  buildPrompt(input: I): string;
  /** Largest output the task may write, in tokens. */
  maxOutputTokens?: number;
  /** Evidence ids the input sends to the provider, for the audit trail. */
  evidenceIds(input: I): string[];
  /** Evidence ids the output cites; each must be one the input sent. */
  citedEvidenceIds(output: O, input: I): string[];
  /**
   * True when a valid reply holds no items although the input had material. Weaker engines
   * sometimes answer with an empty list; the pipeline asks once more before accepting it.
   */
  isEmpty?(output: O): boolean;
  /** Source segment ids the input sends (tasks that read source text). */
  segmentIds?(input: I): string[];
  /** Segment ids the output cites; each must be one the input sent. */
  citedSegmentIds?(output: O, input: I): string[];
}

export interface AIUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  costUsd: number;
}

/** A failed first reply and why it failed, fed back for one retry. */
export interface AIRepair {
  previous: unknown;
  error: string;
  /** The reply was valid but listed nothing; ask for a second look instead of a fix. */
  empty?: boolean;
}

export interface AIProviderResult {
  /** Raw structured output, validated against the task's schema by the caller. */
  output: unknown;
  usage: AIUsage;
  model: string;
}

export interface AIProvider {
  /** Stored in ai_runs.provider. */
  readonly id: string;
  /** Shown in progress steps, e.g. "Reading 25 parts with Claude". */
  readonly name: string;
  /** True for engines that call no paid model (Resigna Basic): the monthly cap doesn't apply. */
  readonly free?: boolean;
  /** Weaker engines get one repair retry when a reply misses the schema (free engines always do). */
  readonly repairs?: boolean;
  /** Engines with small limits ask the source reader to send less text per run. */
  readonly maxInputChars?: number;
  /**
   * `repair` is set on a second try after the first reply failed the task's
   * schema: engines that can (the non-Claude engines) show the model its own
   * reply and the validator's error. Others may ignore it.
   */
  runTask<I, O>(task: AITask<I, O>, input: I, repair?: AIRepair): Promise<AIProviderResult>;
  /**
   * Called before a run is recorded or any model is called. A provider that can switch to a
   * deeper engine throws AIRunError('deep_choice_needed') here when the person must choose.
   */
  preflight?<I, O>(task: AITask<I, O>, input: I): void;
}

/** Evidence as AI is allowed to see it: pseudonymous, consent-filtered. */
export interface EligibleEvidence {
  evidenceId: string;
  sourceId: string;
  studyId: string;
  participantId: string | null;
  participantLabel: string | null;
  evidenceType: string;
  content: string;
  startOffset: number | null;
  endOffset: number | null;
  speaker: string | null;
  /** 'suggested' or 'accepted' (rejected evidence is never eligible). */
  validationStatus: string;
}

/** A researcher note as AI is allowed to see it (ai_eligible_notes): context only, never evidence. */
export interface EligibleNote {
  noteId: string;
  sourceId: string;
  studyId: string;
  participantLabel: string | null;
  content: string;
  startMs: number | null;
}

/** A part of a source AI may read (ai_eligible_segments): consent-filtered, pseudonymous. */
export interface EligibleSegment {
  segmentId: string;
  ordinal: number;
  kind: string;
  /** Code point offsets into the source text, end exclusive. */
  startOffset: number;
  endOffset: number;
  startMs: number | null;
  speaker: string | null;
  isResearcher: boolean;
  participantId: string | null;
  participantLabel: string | null;
  content: string;
}

export interface WorkspaceAISettings {
  workspaceId: string;
  aiEnabled: boolean;
  monthlyCapUsd: number;
  inferenceRegion: 'global' | 'us';
  enabledAt: string | null;
  /** Free gets Resigna Basic (rule-based, no cost); paid (trial, Pro, Atlas) gets Motif. */
  plan: WorkspacePlan;
  /** What to do when a task needs deeper thinking: ask the person first, or switch on its own. */
  deepMode: DeepMode;
  /** Deep (Chorus) runs the plan includes this month; null when the plan has none. */
  deepRunsLimit: number | null;
  /** Deep runs used so far this month. */
  deepRunsUsed: number;
  /** The plan in effect; absent when it could not be read. */
  planName?: 'free' | 'pro' | 'atlas';
  /** What R-Agent runs start with (Settings, R-Agent). */
  agent: AgentDefaults;
  /** Engines the Resigna team has switched off platform-wide (admin panel > Controls). */
  disabledEngines?: ('motif' | 'chorus')[];
}

export interface AgentDefaults {
  /** Most one run may spend before it stops and asks. */
  spendLimitUsd: number;
  /** Draft insights with Chorus; each run can change it. */
  chorusInsights: boolean;
  /** Check findings against their quotes with Chorus (Atlas). */
  chorusCheck: boolean;
}

export type DeepMode = 'ask' | 'auto';

export type WorkspacePlan = 'free' | 'paid';

export const DEFAULT_AI_SETTINGS: Omit<WorkspaceAISettings, 'workspaceId'> = {
  aiEnabled: true,
  monthlyCapUsd: 5,
  inferenceRegion: 'global',
  enabledAt: null,
  plan: 'free',
  deepMode: 'ask',
  deepRunsLimit: null,
  deepRunsUsed: 0,
  agent: { spendLimitUsd: 0.6, chorusInsights: true, chorusCheck: true },
};
