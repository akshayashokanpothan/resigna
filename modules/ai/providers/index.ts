import 'server-only';
import type { AIProvider, ModelTier, WorkspaceAISettings } from '../types';
import { testEngineOf } from '../test-engine';
import { GroqProvider } from './groq.provider';
import { OllamaProvider } from './ollama.provider';
import { AnthropicProvider } from './anthropic.provider';
import { OpenRouterProvider } from './openrouter.provider';
import { RulesProvider } from './rules/rules.provider';

/**
 * The engine for a run. With AI_PROVIDER=openrouter (OPENROUTER_API_KEY) or groq (GROQ_API_KEY)
 * set (never on production), every workspace gets free test models, for
 * testing with synthetic data. Otherwise paid workspaces get Claude when the
 * server has ANTHROPIC_API_KEY; everyone else (and paid workspaces on a server
 * without a key) gets Resigna Basic, the free rule-based engine.
 */
export function getAIProvider(
  settings: Pick<WorkspaceAISettings, 'inferenceRegion' | 'plan'>,
  env: Record<string, string | undefined> = process.env,
): AIProvider {
  const testEngine = testEngineOf(env);
  if (testEngine === 'ollama') {
    const models: Partial<Record<ModelTier, string>> = {};
    if (env.OLLAMA_MODEL_FAST) models.fast = env.OLLAMA_MODEL_FAST;
    if (env.OLLAMA_MODEL_BALANCED) models.balanced = env.OLLAMA_MODEL_BALANCED;
    if (env.OLLAMA_MODEL_DEEP) models.deep = env.OLLAMA_MODEL_DEEP;
    return new OllamaProvider({
      models,
      ...(env.OLLAMA_MODEL ? { model: env.OLLAMA_MODEL } : {}),
      ...(env.OLLAMA_BASE_URL ? { baseUrl: env.OLLAMA_BASE_URL } : {}),
      ...(env.OLLAMA_ACCESS_CLIENT_ID && env.OLLAMA_ACCESS_CLIENT_SECRET
        ? {
            access: {
              clientId: env.OLLAMA_ACCESS_CLIENT_ID,
              clientSecret: env.OLLAMA_ACCESS_CLIENT_SECRET,
            },
          }
        : {}),
    });
  }
  if (testEngine === 'groq') {
    const models: Partial<Record<ModelTier, string>> = {};
    if (env.GROQ_MODEL_FAST) models.fast = env.GROQ_MODEL_FAST;
    if (env.GROQ_MODEL_BALANCED) models.balanced = env.GROQ_MODEL_BALANCED;
    if (env.GROQ_MODEL_DEEP) models.deep = env.GROQ_MODEL_DEEP;
    return new GroqProvider(env.GROQ_API_KEY!.trim(), {
      models,
      ...(env.GROQ_MODEL_BACKUP !== undefined ? { backup: env.GROQ_MODEL_BACKUP || null } : {}),
    });
  }
  if (testEngine === 'openrouter') {
    const models: Partial<Record<ModelTier, string>> = {};
    if (env.OPENROUTER_MODEL_FAST) models.fast = env.OPENROUTER_MODEL_FAST;
    if (env.OPENROUTER_MODEL_BALANCED) models.balanced = env.OPENROUTER_MODEL_BALANCED;
    if (env.OPENROUTER_MODEL_DEEP) models.deep = env.OPENROUTER_MODEL_DEEP;
    return new OpenRouterProvider(env.OPENROUTER_API_KEY!.trim(), {
      models,
      ...(env.OPENROUTER_MODEL_BACKUP !== undefined
        ? { backup: env.OPENROUTER_MODEL_BACKUP || null }
        : {}),
      ...(env.OPENROUTER_MODEL_QUICK !== undefined
        ? {
            quick: env.OPENROUTER_MODEL_QUICK.split(',')
              .map((m) => m.trim())
              .filter(Boolean),
          }
        : {}),
      ...(env.NEXT_PUBLIC_APP_URL ? { appUrl: env.NEXT_PUBLIC_APP_URL } : {}),
    });
  }

  const key = env.ANTHROPIC_API_KEY;
  if (settings.plan === 'paid' && key) {
    const models: Partial<Record<ModelTier, string>> = {};
    if (env.AI_MODEL_FAST) models.fast = env.AI_MODEL_FAST;
    if (env.AI_MODEL_BALANCED) models.balanced = env.AI_MODEL_BALANCED;
    if (env.AI_MODEL_DEEP) models.deep = env.AI_MODEL_DEEP;
    return new AnthropicProvider(key, { models, region: settings.inferenceRegion });
  }
  return new RulesProvider();
}
