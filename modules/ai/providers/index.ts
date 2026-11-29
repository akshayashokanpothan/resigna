import 'server-only';
import type { AIProvider, ModelTier, WorkspaceAISettings } from '../types';
import { AnthropicProvider } from './anthropic.provider';
import { RulesProvider } from './rules/rules.provider';

/**
 * The engine for a run. Paid workspaces get Claude when the server has
 * ANTHROPIC_API_KEY; everyone else (and paid workspaces on a server without a
 * key) gets Resigna Basic, the free rule-based engine that calls no model.
 */
export function getAIProvider(
  settings: Pick<WorkspaceAISettings, 'inferenceRegion' | 'plan'>,
): AIProvider {
  const key = process.env.ANTHROPIC_API_KEY;
  if (settings.plan === 'paid' && key) {
    const models: Partial<Record<ModelTier, string>> = {};
    if (process.env.AI_MODEL_FAST) models.fast = process.env.AI_MODEL_FAST;
    if (process.env.AI_MODEL_BALANCED) models.balanced = process.env.AI_MODEL_BALANCED;
    if (process.env.AI_MODEL_DEEP) models.deep = process.env.AI_MODEL_DEEP;
    return new AnthropicProvider(key, { models, region: settings.inferenceRegion });
  }
  return new RulesProvider();
}
