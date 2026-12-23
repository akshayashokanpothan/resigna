import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';

/** Header the page sends after the person picked an engine for a heavy task. */
export const ENGINE_HEADER = 'x-resigna-engine';

export type EngineChoice = 'chorus' | 'standard';

export interface EngineContext {
  /** What the person chose for this run, if they were asked. */
  choice: EngineChoice | null;
  /** The R-Agent run this AI call is part of, recorded on its ai_runs row. */
  agentRunId?: string;
  /** Adds a progress step to the run's stream (set by streamRun). */
  onStep?: (step: {
    id: string;
    label: string;
    state: 'running' | 'done';
    detail?: string;
  }) => void;
}

const store = new AsyncLocalStorage<EngineContext>();

export const runWithEngineContext = <T>(ctx: EngineContext, fn: () => T): T => store.run(ctx, fn);
export const engineContext = (): EngineContext | undefined => store.getStore();

export function parseEngineChoice(value: string | null | undefined): EngineChoice | null {
  return value === 'chorus' || value === 'standard' ? value : null;
}
