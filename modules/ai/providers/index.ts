import 'server-only';
import type { AIProvider, ModelTier, WorkspaceAISettings } from '../types';
import { betaEngineOf } from '../beta-engine';
import { AnthropicProvider } from './anthropic.provider';
import {
  GEMINI_PRESET,
  OPENAI_PRESET,
  OpenAICompatibleProvider,
  SARVAM_PRESET,
} from './openai-compatible.provider';
import { RulesProvider } from './rules/rules.provider';
import { SwitchingProvider } from './switching.provider';
import { deepRunsLeft } from '../deep';

/**
 * The engine for a run. With AI_PROVIDER=sarvam, openai, gemini or claude (and that
 * engine's API key) set, never on production, every workspace uses it, so Beta
 * can be tested on it. A workspace whose owner turned on early-access AI (after the
 * consent note) runs on Sarvam when the server has SARVAM_API_KEY, on any build.
 * Otherwise paid workspaces get Claude when the server has
 * ANTHROPIC_API_KEY; everyone else (and paid workspaces on a server without a
 * key) gets Resigna Basic, the free rule-based engine.
 */
export function getAIProvider(
  settings: Pick<WorkspaceAISettings, 'inferenceRegion' | 'plan' | 'earlyAccessAi'> &
    Partial<Pick<WorkspaceAISettings, 'deepMode' | 'deepRunsLimit' | 'deepRunsUsed'>>,
  env: Record<string, string | undefined> = process.env,
): AIProvider {
  const standard = standardProvider(settings, env);
  return withChorus(standard, settings, env);
}

/**
 * Chorus, the deeper engine, is Claude: Sonnet for the lighter tiers, Opus for deep work.
 * Only added when the plan includes deep runs (Pro, Atlas), the server has ANTHROPIC_API_KEY
 * and the everyday engine is not already Claude.
 */
function withChorus(
  standard: AIProvider,
  settings: Partial<Pick<WorkspaceAISettings, 'deepMode' | 'deepRunsLimit' | 'deepRunsUsed'>> &
    Pick<WorkspaceAISettings, 'inferenceRegion'>,
  env: Record<string, string | undefined>,
): AIProvider {
  const key = env.ANTHROPIC_API_KEY?.trim();
  const limit = settings.deepRunsLimit;
  if (!key || !limit || standard.id === 'anthropic' || standard.free) return standard;
  const chorus = new AnthropicProvider(key, {
    models: chorusModels(env),
    region: settings.inferenceRegion,
  });
  return new SwitchingProvider(standard, chorus, {
    mode: settings.deepMode ?? 'ask',
    deepRunsLimit: limit,
    deepRunsLeft: deepRunsLeft(limit, settings.deepRunsUsed ?? 0),
  });
}

function standardProvider(
  settings: Pick<WorkspaceAISettings, 'inferenceRegion' | 'plan' | 'earlyAccessAi'>,
  env: Record<string, string | undefined>,
): AIProvider {
  const beta = betaEngineOf(env);
  if (beta === 'claude') {
    return new AnthropicProvider(env.ANTHROPIC_API_KEY!.trim(), {
      models: claudeModels(env),
      region: settings.inferenceRegion,
    });
  }
  if (beta) {
    const upper = beta.toUpperCase();
    const models: Partial<Record<ModelTier, string>> = {};
    if (env[`${upper}_MODEL_FAST`]) models.fast = env[`${upper}_MODEL_FAST`];
    if (env[`${upper}_MODEL_BALANCED`]) models.balanced = env[`${upper}_MODEL_BALANCED`];
    if (env[`${upper}_MODEL_DEEP`]) models.deep = env[`${upper}_MODEL_DEEP`];
    const preset = { sarvam: SARVAM_PRESET, openai: OPENAI_PRESET, gemini: GEMINI_PRESET }[beta];
    return new OpenAICompatibleProvider(preset, env[`${upper}_API_KEY`]!.trim(), { models });
  }

  const sarvamKey = env.SARVAM_API_KEY?.trim();
  if (settings.earlyAccessAi && sarvamKey) {
    const models: Partial<Record<ModelTier, string>> = {};
    if (env.SARVAM_MODEL_FAST) models.fast = env.SARVAM_MODEL_FAST;
    if (env.SARVAM_MODEL_BALANCED) models.balanced = env.SARVAM_MODEL_BALANCED;
    if (env.SARVAM_MODEL_DEEP) models.deep = env.SARVAM_MODEL_DEEP;
    return new OpenAICompatibleProvider(SARVAM_PRESET, sarvamKey, { models });
  }

  const key = env.ANTHROPIC_API_KEY;
  if (settings.plan === 'paid' && key) {
    return new AnthropicProvider(key, {
      models: claudeModels(env),
      region: settings.inferenceRegion,
    });
  }
  return new RulesProvider();
}

function claudeModels(env: Record<string, string | undefined>): Partial<Record<ModelTier, string>> {
  const models: Partial<Record<ModelTier, string>> = {};
  if (env.AI_MODEL_FAST) models.fast = env.AI_MODEL_FAST;
  if (env.AI_MODEL_BALANCED) models.balanced = env.AI_MODEL_BALANCED;
  if (env.AI_MODEL_DEEP) models.deep = env.AI_MODEL_DEEP;
  return models;
}

/** Chorus models per tier; AI_MODEL_FAST / _BALANCED / _DEEP override them. */
function chorusModels(env: Record<string, string | undefined>): Partial<Record<ModelTier, string>> {
  return {
    fast: env.AI_MODEL_FAST || 'claude-sonnet-5-5',
    balanced: env.AI_MODEL_BALANCED || 'claude-sonnet-5-5',
    deep: env.AI_MODEL_DEEP || 'claude-opus-5-5',
  };
}
