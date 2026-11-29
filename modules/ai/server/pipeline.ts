import type { AIProvider, AITask, AIUsage, WorkspaceAISettings } from '../types';

/** Why an AI run did not happen or was not accepted. */
export type AIRunErrorCode =
  | 'ai_disabled'
  | 'cap_reached'
  | 'invalid_input'
  | 'ineligible_evidence'
  | 'invalid_output'
  | 'uncited_evidence'
  | 'provider_failed';

export class AIRunError extends Error {
  constructor(
    readonly code: AIRunErrorCode,
    message: string,
    readonly runId: string | null = null,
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
}): Promise<{ runId: string; output: O; usage: AIUsage }> {
  const { task, provider, recorder, guards } = args;

  const settings = await guards.settings();
  if (!settings.aiEnabled)
    throw new AIRunError('ai_disabled', 'AI is turned off for this workspace.');
  if ((await guards.spend()) >= settings.monthlyCapUsd) {
    throw new AIRunError('cap_reached', 'This workspace has reached its AI limit for the month.');
  }

  const parsedInput = task.input.safeParse(args.input);
  if (!parsedInput.success) throw new AIRunError('invalid_input', parsedInput.error.message);
  const input = parsedInput.data;

  const evidenceIds = task.evidenceIds(input);
  const eligible = await guards.eligibleEvidenceIds();
  const blocked = evidenceIds.filter((id) => !eligible.has(id));
  if (blocked.length > 0) {
    throw new AIRunError(
      'ineligible_evidence',
      `${blocked.length} piece(s) of evidence can't be sent to AI (consent or sensitivity).`,
    );
  }

  const prompt = task.buildPrompt(input);
  const runId = await recorder.start({
    task: task.id,
    taskVersion: task.version,
    provider: provider.id,
    evidenceIds,
    prompt,
  });

  let result;
  try {
    result = await provider.runTask(task, input);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await recorder.finish(runId, { status: 'failed', error: message });
    throw new AIRunError('provider_failed', message, runId);
  }

  const parsedOutput = task.output.safeParse(result.output);
  if (!parsedOutput.success) {
    await recorder.finish(runId, {
      status: 'failed',
      model: result.model,
      usage: result.usage,
      error: 'output did not match the task schema',
    });
    throw new AIRunError('invalid_output', parsedOutput.error.message, runId);
  }

  const sent = new Set(evidenceIds);
  const uncited = task.citedEvidenceIds(parsedOutput.data).filter((id) => !sent.has(id));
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
    summary: { citedEvidence: task.citedEvidenceIds(parsedOutput.data).length },
  });
  return { runId, output: parsedOutput.data, usage: result.usage };
}
