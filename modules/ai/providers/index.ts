import 'server-only';
import type { AIProvider, ModelTier, WorkspaceAISettings } from '../types';
import { AnthropicProvider } from './anthropic.provider';
import { DemoAIProvider } from './demo.provider';

/**
 * The provider for a run: Claude when ANTHROPIC_API_KEY is set; the demo
 * provider (no model, canned suggestions) only when AI_DEMO_PROVIDER=1, for
 * local development and end-to-end tests; otherwise none, and AI features say
 * AI isn't set up yet.
 */
export function getAIProvider(
  settings: Pick<WorkspaceAISettings, 'inferenceRegion'>,
): AIProvider | null {
  const key = process.env.ANTHROPIC_API_KEY;
  if (key) {
    const models: Partial<Record<ModelTier, string>> = {};
    if (process.env.AI_MODEL_FAST) models.fast = process.env.AI_MODEL_FAST;
    if (process.env.AI_MODEL_BALANCED) models.balanced = process.env.AI_MODEL_BALANCED;
    if (process.env.AI_MODEL_DEEP) models.deep = process.env.AI_MODEL_DEEP;
    return new AnthropicProvider(key, { models, region: settings.inferenceRegion });
  }
  if (process.env.AI_DEMO_PROVIDER === '1') return new DemoAIProvider();
  return null;
}
