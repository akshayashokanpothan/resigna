import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { AIProvider, AIProviderResult, AITask, AIUsage, ModelTier } from '../types';

/**
 * The first real provider (decision AI3): Anthropic Claude, one model per
 * tier. Structured outputs make the reply match the task's schema; the run
 * pipeline still validates it and checks every citation.
 */

/** Default model per tier (AI3). Override with AI_MODEL_FAST / _BALANCED / _DEEP. */
export const DEFAULT_MODELS: Record<ModelTier, string> = {
  fast: 'claude-haiku-5-5',
  balanced: 'claude-sonnet-5-5',
  deep: 'claude-opus-5-5',
};

/** Thinking depth per tier: extraction needs little, insight drafting more. */
const EFFORT: Record<ModelTier, 'low' | 'medium' | 'high'> = {
  fast: 'low',
  balanced: 'medium',
  deep: 'high',
};

/** USD per million tokens (list prices, Nov 2026). Cache writes 1.25×, reads 0.1× input unless set. */
const PRICES: Record<string, { input: number; output: number; cacheRead?: number }> = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
  'claude-sonnet-5': { input: 2, output: 10 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-opus-5': { input: 5, output: 25 },
  'claude-opus-4-8': { input: 5, output: 25 },
};
/** Unknown models are priced at the most expensive tier, so the cap errs on the safe side. */
const FALLBACK_PRICE: { input: number; output: number; cacheRead?: number } = {
  input: 10,
  output: 50,
};

interface TokenCounts {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/**
 * Amazon Bedrock names the same models differently ("global.anthropic.claude-sonnet-5-5",
 * "anthropic.claude-sonnet-5-5-v1:0"): strip the profile prefix, vendor prefix and version suffix.
 */
export function canonicalModel(model: string): string {
  return model
    .replace(/^(global|us|eu|au|jp|ca|apac)\./, '')
    .replace(/^anthropic\./, '')
    .replace(/-v\d+:\d+$/, '');
}

export function costOf(model: string, t: TokenCounts): number {
  const p = PRICES[canonicalModel(model)] ?? FALLBACK_PRICE;
  const cacheRead = p.cacheRead ?? p.input * 0.1;
  return (
    (t.input * p.input +
      t.output * p.output +
      t.cacheRead * cacheRead +
      t.cacheWrite * p.input * 1.25) /
    1_000_000
  );
}

/** Models that support server-side refusal fallbacks (Haiku doesn't). */
const SUPPORTS_FALLBACKS = new Set(['claude-sonnet-5-5', 'claude-opus-5-5']);

export class AnthropicProvider implements AIProvider {
  readonly id: string;
  // Shown to people: the paid plan's engine is called Motif.
  readonly name = 'Motif';
  private readonly client: Anthropic;

  constructor(
    apiKey: string,
    private readonly options: {
      models?: Partial<Record<ModelTier, string>>;
      /** 'us' keeps inference in the US (workspace setting); 'global' lets Anthropic route. */
      region?: 'global' | 'us';
      /** A ready client, e.g. the Amazon Bedrock one; `apiKey` is then unused. */
      client?: Anthropic;
      /** Stored in ai_runs.provider (default 'anthropic'). */
      id?: string;
      /** Bedrock: no Anthropic-only beta fallbacks or inference_geo. */
      bedrock?: boolean;
    } = {},
  ) {
    this.id = options.id ?? 'anthropic';
    this.client = options.client ?? new Anthropic({ apiKey, maxRetries: 2, timeout: 110_000 });
  }

  modelFor(tier: ModelTier): string {
    return this.options.models?.[tier] ?? DEFAULT_MODELS[tier];
  }

  async runTask<I, O>(task: AITask<I, O>, input: I): Promise<AIProviderResult> {
    const model = this.modelFor(task.tier);
    const response = await this.client.beta.messages.create({
      model,
      max_tokens: task.maxOutputTokens ?? 8000,
      // The task's instructions never change between runs, so they are cached.
      system: [{ type: 'text', text: task.system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: task.buildPrompt(input) }],
      output_config: {
        effort: EFFORT[task.tier],
        format: zodOutputFormat(task.output as never),
      },
      ...(this.options.region === 'us' && !this.options.bedrock ? { inference_geo: 'us' } : {}),
      ...(SUPPORTS_FALLBACKS.has(model) && !this.options.bedrock
        ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
        : {}),
    });

    const usage = usageOf(response);
    if (response.stop_reason === 'refusal') {
      throw new ProviderError('The model declined this request.', usage, response.model);
    }
    if (response.stop_reason === 'max_tokens') {
      throw new ProviderError(
        'The reply was too long and was cut off. Try a shorter source.',
        usage,
        response.model,
      );
    }
    const text = response.content
      .filter((b) => b.type === 'text')
      .map((b) => (b as { text: string }).text)
      .join('');
    let output: unknown;
    try {
      output = JSON.parse(text);
    } catch {
      throw new ProviderError(
        'The model returned something that was not JSON.',
        usage,
        response.model,
      );
    }
    return { output, usage, model: response.model };
  }
}

/** A provider failure that still cost money: the pipeline records the usage. */
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly usage: AIUsage,
    readonly model: string,
  ) {
    super(message);
  }
}

function usageOf(response: Anthropic.Beta.BetaMessage): AIUsage {
  const u = response.usage;
  const counts: TokenCounts = {
    input: u.input_tokens,
    output: u.output_tokens,
    cacheRead: u.cache_read_input_tokens ?? 0,
    cacheWrite: u.cache_creation_input_tokens ?? 0,
  };
  // With a fallback, each model that ran is billed at its own price.
  const iterations = (u.iterations ?? []).filter(
    (it): it is Extract<typeof it, { type: 'message' | 'fallback_message' }> =>
      it.type === 'message' || it.type === 'fallback_message',
  );
  const costUsd = iterations.length
    ? iterations.reduce(
        (sum, it) =>
          sum +
          costOf(it.model ?? response.model, {
            input: it.input_tokens,
            output: it.output_tokens,
            cacheRead: it.cache_read_input_tokens ?? 0,
            cacheWrite: it.cache_creation_input_tokens ?? 0,
          }),
        0,
      )
    : costOf(response.model, counts);
  return {
    inputTokens: counts.input,
    outputTokens: counts.output,
    cacheReadTokens: counts.cacheRead,
    cacheWriteTokens: counts.cacheWrite,
    costUsd,
  };
}
