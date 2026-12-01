import type { AIProvider, AIProviderResult, AITask } from '../types';

/**
 * A provider that calls no model: it returns whatever the test gives it.
 * Phase 3 uses it to test the run pipeline (audit row, schema check, citation
 * check, cap) before a real provider exists.
 */
export class FakeAIProvider implements AIProvider {
  readonly id = 'fake';
  readonly name = 'Fake AI';
  readonly calls: { taskId: string; prompt: string }[] = [];

  constructor(
    private readonly respond: (taskId: string, input: unknown) => unknown,
    private readonly costUsd = 0,
  ) {}

  async runTask<I, O>(task: AITask<I, O>, input: I): Promise<AIProviderResult> {
    this.calls.push({ taskId: task.id, prompt: task.buildPrompt(input) });
    return {
      output: this.respond(task.id, input),
      usage: { inputTokens: 0, outputTokens: 0, costUsd: this.costUsd },
      model: 'fake-1',
    };
  }
}
