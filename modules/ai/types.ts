import type { z } from 'zod';

/**
 * Task-based AI interfaces (AI Implementation Plan v1.0, hook 5). Each AI
 * feature is a versioned task with typed input and output, so prompts,
 * models and evaluation are per task, and swapping provider changes no UI.
 * Phase 3 ships the interfaces and a fake provider only: no AI calls.
 */

/** Model size by job: fast extraction, balanced cards and clustering, deep drafting. */
export type ModelTier = 'fast' | 'balanced' | 'deep';

export interface AITask<I, O> {
  /** Kebab-case id, stored in ai_runs.task. */
  id: string;
  /** Bumped whenever the prompt or schema changes; stored in ai_runs.task_version. */
  version: number;
  tier: ModelTier;
  description: string;
  input: z.ZodType<I>;
  output: z.ZodType<O>;
  /** Stable system instructions (cached by the provider). */
  system: string;
  /** The per-run message built from validated input. */
  buildPrompt(input: I): string;
  /** Evidence ids the input sends to the provider, for the audit trail. */
  evidenceIds(input: I): string[];
  /** Evidence ids the output cites; each must be one the input sent. */
  citedEvidenceIds(output: O): string[];
}

export interface AIUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  costUsd: number;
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
  runTask<I, O>(task: AITask<I, O>, input: I): Promise<AIProviderResult>;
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
}

export interface WorkspaceAISettings {
  workspaceId: string;
  aiEnabled: boolean;
  monthlyCapUsd: number;
  inferenceRegion: 'global' | 'us';
  enabledAt: string | null;
}

export const DEFAULT_AI_SETTINGS: Omit<WorkspaceAISettings, 'workspaceId'> = {
  aiEnabled: false,
  monthlyCapUsd: 5,
  inferenceRegion: 'global',
  enabledAt: null,
};
