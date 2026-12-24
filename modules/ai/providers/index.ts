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
import { FallbackProvider, bedrockConfigured, createBedrockProvider } from './bedrock.provider';
import { deepRunsLeft } from '../deep';

/**
 * The engine for a run. With AI_PROVIDER=sarvam, openai, gemini or claude (and that
 * engine's API key) set, never on production, every workspace uses it, so Beta
 * can be tested on it. Paid workspaces (trial, Pro, Atlas) run on Motif (Sarvam) when the server has
 * SARVAM_API_KEY, on any build; without it they get Claude when the server has
 * ANTHROPIC_API_KEY; everyone else (and paid workspaces on a server without a
 * key) gets Resigna Basic, the free rule-based engine.
 */
export function getAIProvider(
  settings: Pick<WorkspaceAISettings, 'inferenceRegion' | 'plan'> &
    Partial<
      Pick<WorkspaceAISettings, 'deepMode' | 'deepRunsLimit' | 'deepRunsUsed' | 'disabledEngines'>
    >,
  env: Record<string, string | undefined> = process.env,
): AIProvider {
  const standard = standardProvider(settings, env);
  return withChorus(standard, settings, env);
}

/** Whether Chorus can be used here: the plan has it, the server has its key and it is switched on. */
export const hasChorus = (...args: Parameters<typeof getAIProvider>): boolean =>
  getAIProvider(...args) instanceof SwitchingProvider;

/**
 * Chorus, the deeper engine, is Claude: Sonnet for the lighter tiers, Opus for deep work.
 * Only added when the plan includes deep runs (Pro, Atlas), the server has a Claude route
 * (ANTHROPIC_API_KEY or AWS credentials for Bedrock) and the everyday engine is not already Claude.
 */
function withChorus(
  standard: AIProvider,
  settings: Partial<
    Pick<WorkspaceAISettings, 'deepMode' | 'deepRunsLimit' | 'deepRunsUsed' | 'disabledEngines'>
  > &
    Pick<WorkspaceAISettings, 'inferenceRegion'>,
  env: Record<string, string | undefined>,
): AIProvider {
  const limit = settings.deepRunsLimit;
  // Switched off by the Resigna team (admin panel): no deep runs are offered or started.
  if (settings.disabledEngines?.includes('chorus')) return standard;
  if (!limit || standard.id === 'anthropic' || standard.id === 'bedrock' || standard.free) {
    return standard;
  }
  const chorus = chorusRoute(settings, env);
  if (!chorus) return standard;
  return new SwitchingProvider(standard, chorus, {
    mode: settings.deepMode ?? 'ask',
    deepRunsLimit: limit,
    deepRunsLeft: deepRunsLeft(limit, settings.deepRunsUsed ?? 0),
  });
}

/**
 * Chorus runs on Claude through Anthropic directly (ANTHROPIC_API_KEY), Amazon Bedrock (AWS
 * credentials, paid from AWS credits), or both: with both, Bedrock goes first and the direct
 * key is the backup. CHORUS_ROUTE=direct flips that order.
 */
function chorusRoute(
  settings: Pick<WorkspaceAISettings, 'inferenceRegion'>,
  env: Record<string, string | undefined>,
): AIProvider | null {
  const key = env.ANTHROPIC_API_KEY?.trim();
  const direct = key
    ? new AnthropicProvider(key, { models: chorusModels(env), region: settings.inferenceRegion })
    : null;
  const bedrock = bedrockConfigured(env) ? createBedrockProvider(env) : null;
  if (direct && bedrock) {
    return env.CHORUS_ROUTE?.trim().toLowerCase() === 'direct'
      ? new FallbackProvider(direct, bedrock)
      : new FallbackProvider(bedrock, direct);
  }
  return bedrock ?? direct;
}

function standardProvider(
  settings: Pick<WorkspaceAISettings, 'inferenceRegion' | 'plan'> &
    Partial<Pick<WorkspaceAISettings, 'disabledEngines'>>,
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

  // Motif switched off by the Resigna team (admin panel): paid workspaces use Resigna Basic
  // until it is switched back on, rather than falling through to a costlier engine.
  if (settings.disabledEngines?.includes('motif')) return new RulesProvider();

  const sarvamKey = env.SARVAM_API_KEY?.trim();
  if (settings.plan === 'paid' && sarvamKey) {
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
