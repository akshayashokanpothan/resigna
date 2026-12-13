'use client';

import { create } from 'zustand';

/**
 * Live progress of AI runs, shown as steps while the server works (Phase 4b).
 * Runs are keyed by what they run on ("source:<id>", "themes:<projectId>"),
 * so the button that starts a run and the panel that shows it stay in step.
 */

export interface AIRunStep {
  id: string;
  label: string;
  state: 'running' | 'done' | 'failed';
  detail?: string;
}

export interface AIRun {
  /** Unique per run, so a new run restarts anything tied to the last one. */
  id: string;
  title: string;
  status: 'running' | 'done' | 'failed';
  steps: AIRunStep[];
  error?: string;
  /** When the run started (ms since epoch), for the elapsed time. */
  startedAt?: number;
  /** Average length of this kind of run in this browser, when there is history. */
  estimateMs?: number;
}

const DURATIONS_KEY = 'resigna-ai-durations';
const DURATIONS_KEPT = 5;

function readDurations(): Record<string, number[]> {
  try {
    const raw = globalThis.localStorage?.getItem(DURATIONS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number[]>) : {};
  } catch {
    return {};
  }
}

/** Average of the last few finished runs with this title ("Finding evidence"), if any. */
export function averageDuration(title: string): number | undefined {
  const list = readDurations()[title];
  if (!list?.length) return undefined;
  return Math.round(list.reduce((a, b) => a + b, 0) / list.length);
}

/** Remembers how long a finished run took, keeping the last few per title. */
export function recordDuration(title: string, ms: number) {
  try {
    const all = readDurations();
    all[title] = [...(all[title] ?? []), Math.round(ms)].slice(-DURATIONS_KEPT);
    globalThis.localStorage?.setItem(DURATIONS_KEY, JSON.stringify(all));
  } catch {
    // Storage full or blocked: the estimate is a nicety, so carry on without it.
  }
}

interface AIRunStore {
  runs: Record<string, AIRun | undefined>;
  set: (key: string, run: AIRun | undefined) => void;
}

export const useAIRunStore = create<AIRunStore>((set) => ({
  runs: {},
  set: (key, run) => set((s) => ({ runs: { ...s.runs, [key]: run } })),
}));

export function useAIRun(key: string): AIRun | undefined {
  return useAIRunStore((s) => s.runs[key]);
}

/** What the page needs to ask when a heavy task could run on the deeper engine (Chorus). */
export interface DeepChoiceRequest {
  id: string;
  deepRunsLeft: number;
  deepRunsLimit: number;
  resolve: (choice: 'chorus' | 'standard' | null, remember: boolean) => void;
}

interface DeepChoiceStore {
  pending: DeepChoiceRequest | null;
  setPending: (pending: DeepChoiceRequest | null) => void;
}

export const useDeepChoiceStore = create<DeepChoiceStore>((set) => ({
  pending: null,
  setPending: (pending) => set({ pending }),
}));

/** Opens the "this needs more thinking" dialog and waits for the person's answer (null = cancelled). */
function askDeepChoice(data: { deepRunsLeft: number; deepRunsLimit: number }) {
  return new Promise<'chorus' | 'standard' | null>((resolve) => {
    useDeepChoiceStore.getState().setPending({
      ...data,
      id: crypto.randomUUID(),
      resolve: (choice, remember) => {
        useDeepChoiceStore.getState().setPending(null);
        if (remember && choice === 'chorus') void rememberAutoSwitch();
        resolve(choice);
      },
    });
  });
}

/** Set by DeepChoiceHost: saves "switch automatically" when the person ticked "don't ask again". */
let rememberAutoSwitch: () => Promise<void> = async () => undefined;
export function setRememberAutoSwitch(fn: () => Promise<void>) {
  rememberAutoSwitch = fn;
}

export class AIRunFailed extends Error {
  constructor(
    message: string,
    readonly code: string | null,
  ) {
    super(message);
  }
}

/** Shortest time a step stays on screen, so a fast engine still reads as steps. */
const STEP_PACE_MS = 450;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The server sends a blank line every 10 s while a run is busy, and AI routes
 * stop at 120 s. Silence much longer than that heartbeat, or a run older than
 * the route's limit, means the answer is not coming: end the card with an
 * error instead of waiting forever.
 */
const SILENCE_LIMIT_MS = 45_000;
const RUN_LIMIT_MS = 150_000;

async function readWithin<T>(
  reader: ReadableStreamDefaultReader<T>,
  ms: number,
): Promise<ReadableStreamReadResult<T> | 'silent'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const silent = new Promise<'silent'>((r) => {
    timer = setTimeout(() => r('silent'), ms);
  });
  try {
    return await Promise.race([reader.read(), silent]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * POSTs to an AI route that streams newline-delimited JSON (see
 * modules/ai/server/stream.ts), records each step under `key` and resolves
 * with the result. Steps are the server's real steps; a step that finished
 * faster than STEP_PACE_MS is shown for that long so people can follow.
 */
export async function runAIStream<T>(args: {
  key: string;
  title: string;
  url: string;
  body?: unknown;
  /** The engine the person chose for a heavy task; set when the run is repeated after the question. */
  engine?: 'chorus' | 'standard';
}): Promise<T> {
  const store = useAIRunStore.getState();
  const estimateMs = averageDuration(args.title);
  let run: AIRun = {
    id: crypto.randomUUID(),
    title: args.title,
    status: 'running',
    steps: [],
    startedAt: Date.now(),
    ...(estimateMs ? { estimateMs } : {}),
  };
  const update = (next: AIRun) => {
    run = next;
    useAIRunStore.getState().set(args.key, run);
  };
  store.set(args.key, run);

  const fail = (message: string, code: string | null): never => {
    update({
      ...run,
      status: 'failed',
      error: message,
      steps: run.steps.map((s) => (s.state === 'running' ? { ...s, state: 'failed' } : s)),
    });
    throw new AIRunFailed(message, code);
  };

  const res = await fetch(args.url, {
    method: 'POST',
    headers: {
      ...(args.body ? { 'content-type': 'application/json' } : {}),
      ...(args.engine ? { 'x-resigna-engine': args.engine } : {}),
    },
    body: args.body ? JSON.stringify(args.body) : undefined,
  }).catch(() => null);
  if (!res) return fail('Could not reach Resigna. Check your connection and try again.', null);
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    return fail(body.error ?? 'The AI run could not start.', body.code ?? null);
  }

  const startedAt = Date.now();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let lastShown = 0;
  let result: T | undefined;
  for (;;) {
    const next = await readWithin(reader, SILENCE_LIMIT_MS);
    if (next === 'silent' || Date.now() - startedAt > RUN_LIMIT_MS) {
      void reader.cancel().catch(() => undefined);
      return fail(
        'Lost touch with the AI run, so its answer may not have arrived. Try again.',
        null,
      );
    }
    const { value, done } = next;
    if (value) buffer += value;
    const lines = buffer.split('\n');
    buffer = done ? '' : (lines.pop() ?? '');
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line) as
        | ({ type: 'step' } & Omit<AIRunStep, 'state'> & { state: 'running' | 'done' })
        | { type: 'result'; result: T }
        | {
            type: 'error';
            error: string;
            code: string | null;
            data?: { deepRunsLeft: number; deepRunsLimit: number };
          };
      if (event.type === 'step') {
        const since = Date.now() - lastShown;
        if (since < STEP_PACE_MS) await wait(STEP_PACE_MS - since);
        lastShown = Date.now();
        const step: AIRunStep = {
          id: event.id,
          label: event.label,
          state: event.state,
          ...(event.detail ? { detail: event.detail } : {}),
        };
        const at = run.steps.findIndex((s) => s.id === step.id);
        update({
          ...run,
          steps: at === -1 ? [...run.steps, step] : run.steps.map((s, i) => (i === at ? step : s)),
        });
      } else if (event.type === 'error') {
        if (event.code === 'deep_choice_needed' && event.data) {
          void reader.cancel().catch(() => undefined);
          const choice = await askDeepChoice(event.data);
          if (!choice) return fail('Cancelled. Nothing was run.', 'cancelled');
          return runAIStream<T>({ ...args, engine: choice });
        }
        return fail(event.error, event.code);
      } else {
        result = event.result;
      }
    }
    if (done) break;
  }
  if (result === undefined) return fail('The AI run stopped before it finished. Try again.', null);
  if (run.startedAt) recordDuration(args.title, Date.now() - run.startedAt);
  update({ ...run, status: 'done' });
  return result;
}
