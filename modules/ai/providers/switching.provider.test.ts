import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

vi.mock('server-only', () => ({}));

import { SwitchingProvider } from './switching.provider';
import { runWithEngineContext } from '../server/engine-choice';
import { AIRunError } from '../server/pipeline';
import { deepRunsLimit, deepRunsLeft } from '../deep';
import type { AIProvider, AITask } from '../types';

const result = (model: string) => ({
  output: {},
  usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0 },
  model,
});
const provider = (id: string): AIProvider => ({
  id,
  name: id,
  runTask: vi.fn(async () => result(id)),
});
const task = (tier: 'fast' | 'deep') =>
  ({ tier, output: z.object({}) }) as unknown as AITask<unknown, unknown>;
const make = (mode: 'ask' | 'auto', left = 3) => {
  const standard = provider('standard');
  const chorus = provider('chorus');
  return {
    standard,
    chorus,
    p: new SwitchingProvider(standard, chorus, { mode, deepRunsLeft: left, deepRunsLimit: 10 }),
  };
};

describe('SwitchingProvider', () => {
  it('runs light tasks on the standard engine without asking', async () => {
    const { p, chorus } = make('ask');
    expect(() => p.preflight(task('fast'))).not.toThrow();
    expect((await p.runTask(task('fast'), {})).model).toBe('standard');
    expect(chorus.runTask).not.toHaveBeenCalled();
  });

  it('sends a task made for Chorus there, whatever was chosen and with no deep run left', async () => {
    const { p, standard } = make('ask', 0);
    const check = { ...task('fast'), engine: 'chorus' as const };
    expect(() => p.preflight(check)).not.toThrow();
    const r = await runWithEngineContext({ choice: 'standard' }, () => p.runTask(check, {}));
    expect(r.model).toBe('chorus');
    expect(standard.runTask).not.toHaveBeenCalled();
  });

  it('asks first on a heavy task in ask mode', () => {
    const { p } = make('ask');
    try {
      p.preflight(task('deep'));
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(AIRunError);
      expect((e as AIRunError).code).toBe('deep_choice_needed');
      expect((e as AIRunError).data).toEqual({ deepRunsLeft: 3, deepRunsLimit: 10 });
    }
  });

  it('switches on its own in auto mode and says so', async () => {
    const { p } = make('auto');
    const onStep = vi.fn();
    const r = await runWithEngineContext({ choice: null, onStep }, async () => {
      p.preflight(task('deep'));
      return p.runTask(task('deep'), {});
    });
    expect(r.model).toBe('chorus');
    expect(onStep).toHaveBeenCalledWith(expect.objectContaining({ id: 'switch-chorus' }));
  });

  it('follows the person’s choice after being asked', async () => {
    const asked = make('ask');
    const yes = await runWithEngineContext({ choice: 'chorus' }, async () => {
      asked.p.preflight(task('deep'));
      return asked.p.runTask(task('deep'), {});
    });
    expect(yes.model).toBe('chorus');
    const no = await runWithEngineContext({ choice: 'standard' }, async () => {
      asked.p.preflight(task('deep'));
      return asked.p.runTask(task('deep'), {});
    });
    expect(no.model).toBe('standard');
  });

  it('stays on the standard engine when no deep runs are left', async () => {
    const { p } = make('auto', 0);
    expect(() => p.preflight(task('deep'))).not.toThrow();
    expect((await p.runTask(task('deep'), {})).model).toBe('standard');
  });
});

describe('deep run allowance', () => {
  it('scales with seats and is none on Free', () => {
    expect(deepRunsLimit('free', 3)).toBeNull();
    expect(deepRunsLimit('pro', 3)).toBe(30);
    expect(deepRunsLimit('atlas', 2)).toBe(120);
    expect(deepRunsLeft(30, 35)).toBe(0);
    expect(deepRunsLeft(null, 0)).toBe(0);
  });
});
