import { MEANINGFUL_MESSAGE, placeholderPaths } from '../tasks/meaningful';
import type { AIProvider, AITask, AIUsage, WorkspaceAISettings } from '../types';

/** Why an AI run did not happen or was not accepted. */
export type AIRunErrorCode =
  | 'plan_required'
  | 'ai_disabled'
  | 'cap_reached'
  | 'invalid_input'
  | 'ineligible_evidence'
  | 'invalid_output'
  | 'uncited_evidence'
  | 'provider_failed'
  | 'deep_choice_needed';

export class AIRunError extends Error {
  constructor(
    readonly code: AIRunErrorCode,
    message: string,
    readonly runId: string | null = null,
    /** Extra facts for the page, e.g. what the choice would cost. */
    readonly data: Record<string, unknown> | null = null,
  ) {
    super(message);
  }
}

export interface AIRunRecorder {
  start(run: {
    task: string;
    taskVersion: number;
    provider: string;
    evidenceIds: string[];
    segmentIds: string[];
    prompt: string;
  }): Promise<string>;
  finish(
    runId: string,
    result:
      | { status: 'succeeded'; model: string; usage: AIUsage; summary: Record<string, unknown> }
      | { status: 'failed'; model?: string; usage?: AIUsage; error: string },
  ): Promise<void>;
}

export interface AIRunGuards {
  settings(): Promise<WorkspaceAISettings>;
  spend(): Promise<number>;
  eligibleEvidenceIds(): Promise<Set<string>>;
  /** Segments AI may read (ai_eligible_segments); needed by tasks that send source text. */
  eligibleSegmentIds?(): Promise<Set<string>>;
}

/**
 * How long the provider may take before the run is recorded as failed. AI
 * routes are cut off at 120 s (maxDuration); stopping first means the run is
 * marked failed and the page is told, instead of the run staying "running"
 * and the page waiting for an answer that never comes.
 */
export const PROVIDER_DEADLINE_MS = 105_000;

function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('The AI took too long to answer. Try again in a few minutes.')),
      ms,
    );
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/**
 * A reply checked against the task's schema. Weaker engines sometimes copy "..." from the
 * schema instead of writing words: that is never an answer, in any task.
 */
function readReply<I, O>(
  task: AITask<I, O>,
  reply: unknown,
): { success: true; data: O } | { success: false; problem: string } {
  const parsed = task.output.safeParse(reply);
  if (!parsed.success) return { success: false, problem: parsed.error.message };
  const dots = placeholderPaths(parsed.data);
  if (dots.length === 0) return { success: true, data: parsed.data };
  return { success: false, problem: `${MEANINGFUL_MESSAGE} See ${dots.slice(0, 5).join(', ')}.` };
}

/**
 * The run pipeline without any database: guards, then provider, then checks.
 * Kept free of Supabase so it can be tested with the fake provider.
 */
export async function runTaskPipeline<I, O>(args: {
  task: AITask<I, O>;
  input: I;
  provider: AIProvider;
  recorder: AIRunRecorder;
  guards: AIRunGuards;
  /** For tests; defaults to PROVIDER_DEADLINE_MS. */
  deadlineMs?: number;
}): Promise<{ runId: string; output: O; usage: AIUsage }> {
  const { task, provider, recorder, guards } = args;

  const settings = await guards.settings();
  if (!settings.aiEnabled)
    throw new AIRunError('ai_disabled', 'AI is turned off for this workspace.');
  if (!provider.free && (await guards.spend()) >= settings.monthlyCapUsd) {
    throw new AIRunError('cap_reached', 'This workspace has reached its AI limit for the month.');
  }

  const parsedInput = task.input.safeParse(args.input);
  if (!parsedInput.success) throw new AIRunError('invalid_input', parsedInput.error.message);
  const input = parsedInput.data;

  const evidenceIds = task.evidenceIds(input);
  if (evidenceIds.length > 0) {
    const eligible = await guards.eligibleEvidenceIds();
    const blocked = evidenceIds.filter((id) => !eligible.has(id));
    if (blocked.length > 0) {
      throw new AIRunError(
        'ineligible_evidence',
        `${blocked.length} piece(s) of evidence can't be sent to AI (consent or sensitivity).`,
      );
    }
  }
  const segmentIds = task.segmentIds?.(input) ?? [];
  if (segmentIds.length > 0) {
    const eligible = guards.eligibleSegmentIds ? await guards.eligibleSegmentIds() : new Set();
    const blocked = segmentIds.filter((id) => !eligible.has(id));
    if (blocked.length > 0) {
      throw new AIRunError(
        'ineligible_evidence',
        `${blocked.length} part(s) of the source can't be sent to AI (consent or sensitivity).`,
      );
    }
  }

  // A provider that can go deeper may need the person's choice first: nothing is recorded or spent yet.
  provider.preflight?.(task, input);

  const prompt = task.buildPrompt(input);
  const runId = await recorder.start({
    task: task.id,
    taskVersion: task.version,
    provider: provider.id,
    evidenceIds,
    segmentIds,
    prompt,
  });

  let result;
  try {
    result = await withDeadline(
      provider.runTask(task, input),
      args.deadlineMs ?? PROVIDER_DEADLINE_MS,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // A provider error can still have cost money (e.g. a reply cut off at the limit).
    const spent = error as { usage?: AIUsage; model?: string };
    await recorder.finish(runId, {
      status: 'failed',
      error: message,
      ...(spent.usage ? { usage: spent.usage } : {}),
      ...(spent.model ? { model: spent.model } : {}),
    });
    throw new AIRunError('provider_failed', message, runId);
  }

  let parsedOutput = readReply(task, result.output);
  // Weaker (non-Claude) engines often miss the schema by a field. Show one retry
  // its own reply and the validator's error, as Claude rarely needs it.
  const emptyFirst = parsedOutput.success && !!task.isEmpty?.(parsedOutput.data);
  if ((!parsedOutput.success || emptyFirst) && (provider.free || provider.repairs)) {
    try {
      const retry = await withDeadline(
        provider.runTask(task, input, {
          previous: result.output,
          error: parsedOutput.success ? 'empty' : parsedOutput.problem.slice(0, 600),
          ...(emptyFirst ? { empty: true } : {}),
        }),
        args.deadlineMs ?? PROVIDER_DEADLINE_MS,
      );
      const again = readReply(task, retry.output);
      if (again.success) {
        parsedOutput = again;
        result = {
          ...retry,
          usage: {
            ...retry.usage,
            inputTokens: retry.usage.inputTokens + result.usage.inputTokens,
            outputTokens: retry.usage.outputTokens + result.usage.outputTokens,
          },
        };
      }
    } catch {
      // Keep the first failure below.
    }
  }
  if (!parsedOutput.success) {
    await recorder.finish(runId, {
      status: 'failed',
      model: result.model,
      usage: result.usage,
      error: 'output did not match the task schema',
    });
    throw new AIRunError(
      'invalid_output',
      'The answer came back incomplete, so nothing from it was saved. Try again.',
      runId,
    );
  }

  const sent = new Set(evidenceIds);
  const sentSegments = new Set(segmentIds);
  const citedEvidence = task.citedEvidenceIds(parsedOutput.data, input);
  const citedSegments = task.citedSegmentIds?.(parsedOutput.data, input) ?? [];
  const uncited = [
    ...citedEvidence.filter((id) => !sent.has(id)),
    ...citedSegments.filter((id) => !sentSegments.has(id)),
  ];
  if (uncited.length > 0) {
    await recorder.finish(runId, {
      status: 'failed',
      model: result.model,
      usage: result.usage,
      error: 'output cited evidence it was not given',
    });
    throw new AIRunError('uncited_evidence', 'The AI cited evidence it was not given.', runId);
  }

  await recorder.finish(runId, {
    status: 'succeeded',
    model: result.model,
    usage: result.usage,
    summary: { citedEvidence: citedEvidence.length, citedSegments: citedSegments.length },
  });
  return { runId, output: parsedOutput.data, usage: result.usage };
}
