import 'server-only';
import type { AIProvider, AIProviderResult, AIRepair, AITask, DeepMode } from '../types';
import { isHeavyTask } from '../deep';
import { AIRunError } from '../server/pipeline';
import { engineContext } from '../server/engine-choice';

/**
 * Runs everything on the standard engine (Motif) and moves a heavy task to the deeper one
 * (Chorus) when the workspace allows it and deep runs are left:
 *  - Auto: switches on its own and says so as a progress step, then the usual steps follow.
 *  - Ask: stops before anything is recorded or spent with 'deep_choice_needed'; the page asks
 *    and runs again with the person's choice.
 * Out of deep runs, the task simply runs on the standard engine.
 */
export class SwitchingProvider implements AIProvider {
  readonly id: string;
  readonly name: string;
  readonly free: boolean | undefined;
  readonly repairs: boolean | undefined;
  readonly maxInputChars: number | undefined;

  constructor(
    private readonly standard: AIProvider,
    private readonly chorus: AIProvider,
    private readonly options: { mode: DeepMode; deepRunsLeft: number; deepRunsLimit: number },
  ) {
    this.id = standard.id;
    this.name = standard.name;
    this.free = standard.free;
    this.repairs = standard.repairs;
    this.maxInputChars = standard.maxInputChars;
  }

  /** Whether this task would move to Chorus, and whether the person must decide first. */
  private decide(task: AITask<unknown, unknown>): 'standard' | 'chorus' | 'ask' {
    if (task.engine === 'chorus') return 'chorus';
    if (!isHeavyTask(task) || this.options.deepRunsLeft <= 0) return 'standard';
    const choice = engineContext()?.choice ?? null;
    if (choice === 'standard') return 'standard';
    if (choice === 'chorus' || this.options.mode === 'auto') return 'chorus';
    return 'ask';
  }

  preflight<I, O>(task: AITask<I, O>): void {
    if (this.decide(task as AITask<unknown, unknown>) !== 'ask') return;
    throw new AIRunError(
      'deep_choice_needed',
      'This task needs more than the usual thinking.',
      null,
      {
        deepRunsLeft: this.options.deepRunsLeft,
        deepRunsLimit: this.options.deepRunsLimit,
      },
    );
  }

  async runTask<I, O>(task: AITask<I, O>, input: I, repair?: AIRepair): Promise<AIProviderResult> {
    if (this.decide(task as AITask<unknown, unknown>) === 'chorus') {
      if (task.engine === 'chorus') return this.chorus.runTask(task, input, repair);
      engineContext()?.onStep?.({
        id: 'switch-chorus',
        label: 'Switching to Chorus: this needs deeper thinking',
        state: 'done',
      });
      return this.chorus.runTask(task, input, repair);
    }
    return this.standard.runTask(task, input, repair);
  }
}
