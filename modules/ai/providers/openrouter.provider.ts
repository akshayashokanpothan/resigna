import { z } from 'zod/v4';
import type { AIProvider, AIProviderResult, AIRepair, AITask, ModelTier } from '../types';

/**
 * OpenRouter, for testing AI features at no cost on free (":free") models.
 * OpenRouter speaks the OpenAI chat completions API, so this is a plain fetch.
 * It is a test engine: free endpoints may log prompts, so it is only used
 * where AI_PROVIDER=openrouter is set outside production (see providers/index.ts),
 * and only with synthetic research data. The run pipeline still validates the
 * reply against the task schema and checks every citation, and suggestions.server
 * still drops any quote it can't find word for word in the source.
 */

export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

/** Free model per tier (checked on openrouter.ai, 1 Dec 2026). Override with OPENROUTER_MODEL_FAST / _BALANCED / _DEEP. */
export const OPENROUTER_DEFAULT_MODELS: Record<ModelTier, string> = {
  // Extraction, observations, tags: small, quick, 256K context.
  fast: 'google/gemma-4-26b-a4b-it:free',
  // Patterns, clustering, insight drafts: larger model, 1M context.
  balanced: 'nvidia/nemotron-3-ultra-550b-a55b:free',
  deep: 'nvidia/nemotron-3-ultra-550b-a55b:free',
};

/** Tried when the tier's model is busy or down (free models are rate limited). Override with OPENROUTER_MODEL_BACKUP. */
export const OPENROUTER_DEFAULT_BACKUP = 'google/gemma-4-31b-it:free';

/**
 * Quicker free models tried after the backup, before falling through to the
 * large model. NVIDIA-hosted, so they aren't held up when Google's free Gemma
 * endpoints are busy. Free models come and go: one that stops being free
 * answers 404 at once and is skipped. Override with OPENROUTER_MODEL_QUICK
 * (comma-separated; empty turns them off). Checked 1 Dec 2026: Nemotron 3 Nano
 * stopped being free, so it was replaced. 3 Dec 2026: Nemotron 3 Super stopped
 * being free too (404), so it was dropped.
 */
export const OPENROUTER_DEFAULT_QUICK = ['nvidia/nemotron-3.5-lightning:free'];

/**
 * How long one run may spend trying models, in all. AI routes stop after
 * 120 s (maxDuration), so this leaves time to record the run as failed and
 * tell the page, instead of the function being cut off mid-run.
 */
export const OPENROUTER_RUN_BUDGET_MS = 95_000;

/** Last resort: OpenRouter's router picks any free model that is up. */
export const OPENROUTER_ANY_FREE = 'openrouter/free';

/** Thinking depth per tier, like the Claude adapter: less thinking answers sooner. */
const EFFORT: Record<ModelTier, 'low' | 'medium' | 'high'> = {
  fast: 'low',
  balanced: 'medium',
  deep: 'high',
};

export interface OpenRouterOptions {
  models?: Partial<Record<ModelTier, string>>;
  backup?: string | null;
  quick?: string[];
  /** How long a run may spend trying models, in all (default OPENROUTER_RUN_BUDGET_MS). */
  budgetMs?: number;
  /** For tests. */
  fetch?: typeof fetch;
  /** Sent as HTTP-Referer so runs show up under the app on openrouter.ai. */
  appUrl?: string;
}

interface ChatCompletion {
  model?: string;
  choices?: { finish_reason?: string | null; message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string; code?: number; metadata?: { raw?: unknown } };
}

export class OpenRouterProvider implements AIProvider {
  readonly id = 'openrouter';
  readonly name = 'OpenRouter (test)';
  /** Only :free models are used, so runs cost nothing and skip the monthly cap. */
  readonly free = true;

  constructor(
    private readonly apiKey: string,
    private readonly options: OpenRouterOptions = {},
  ) {}

  modelFor(tier: ModelTier): string {
    return this.options.models?.[tier] ?? OPENROUTER_DEFAULT_MODELS[tier];
  }

  /** The models to try in order: the tier's, the backup, the quick ones, the other defaults, then any free model. */
  candidatesFor(tier: ModelTier): string[] {
    const backup =
      this.options.backup === undefined ? OPENROUTER_DEFAULT_BACKUP : this.options.backup;
    const quick = this.options.quick ?? OPENROUTER_DEFAULT_QUICK;
    return [
      ...new Set(
        [
          this.modelFor(tier),
          backup,
          ...quick,
          ...Object.values(OPENROUTER_DEFAULT_MODELS),
          OPENROUTER_ANY_FREE,
        ].filter((m): m is string => !!m),
      ),
    ];
  }

  async runTask<I, O>(task: AITask<I, O>, input: I, repair?: AIRepair): Promise<AIProviderResult> {
    const schema = z.toJSONSchema(task.output as z.ZodType, { target: 'draft-7' });
    const messages = [
      {
        role: 'system',
        // Not every free endpoint enforces response_format, so the schema is in the prompt too.
        content: `${task.system}\n\nReply with one JSON object only, no prose and no code fences. It must match this JSON schema:\n${JSON.stringify(schema)}`,
      },
      { role: 'user', content: task.buildPrompt(input) },
      ...(repair
        ? [
            { role: 'assistant', content: JSON.stringify(repair.previous).slice(0, 6000) },
            {
              role: 'user',
              content: `That reply did not match the schema: ${repair.error}\nReply again with one corrected JSON object only.`,
            },
          ]
        : []),
    ];

    // Free models are often rate limited upstream. Try each candidate in turn
    // and only give up when every one is busy.
    const busy: string[] = [];
    const deadline = Date.now() + (this.options.budgetMs ?? OPENROUTER_RUN_BUDGET_MS);
    for (const model of this.candidatesFor(task.tier)) {
      const left = deadline - Date.now();
      if (left < 5_000) {
        throw new Error(
          `The free models took too long to answer. Try again in a few minutes. (${busy.join('; ')})`.slice(
            0,
            900,
          ),
        );
      }
      const attempt = await this.call(task, model, messages, schema, left);
      if (attempt.kind === 'busy') {
        busy.push(`${model}: ${attempt.detail}`);
        console.warn(`[openrouter] ${model} skipped: ${attempt.detail}`);
        continue;
      }
      return attempt.result;
    }
    throw new Error(
      `No free model could answer right now (busy, over the free daily limit, or not valid JSON). Try again in a few minutes. (${busy.join('; ')})`.slice(
        0,
        900,
      ),
    );
  }

  private async call<I, O>(
    task: AITask<I, O>,
    model: string,
    messages: { role: string; content: string }[],
    schema: unknown,
    timeoutMs = 110_000,
  ): Promise<{ kind: 'busy'; detail: string } | { kind: 'done'; result: AIProviderResult }> {
    const doFetch = this.options.fetch ?? fetch;
    let response: Response;
    try {
      response = await doFetch(OPENROUTER_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          ...(this.options.appUrl ? { 'HTTP-Referer': this.options.appUrl } : {}),
          'X-Title': 'Resigna (test)',
        },
        body: JSON.stringify({
          model,
          max_tokens: task.maxOutputTokens ?? 8000,
          temperature: 0.2,
          reasoning: { effort: EFFORT[task.tier] },
          messages,
          response_format: {
            type: 'json_schema',
            json_schema: { name: task.id.replace(/[^a-zA-Z0-9_-]/g, '_'), strict: false, schema },
          },
        }),
        signal: AbortSignal.timeout(Math.min(110_000, timeoutMs)),
      });
    } catch (error) {
      // Out of time for this model: the run's time check decides whether another gets a turn.
      if (error instanceof Error && error.name === 'TimeoutError') {
        return { kind: 'busy', detail: 'took too long to answer' };
      }
      throw new Error(
        `Couldn't reach OpenRouter: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    const body = (await response.json().catch(() => ({}))) as ChatCompletion;
    if (!response.ok || body.error) {
      const status = body.error?.code ?? response.status;
      const detail = errorDetail(status, body);
      if (status === 401) throw new Error('OpenRouter rejected the API key (OPENROUTER_API_KEY).');
      if (status === 402) {
        throw new Error(`OpenRouter wants credits for ${model}. Use a ":free" model. (${detail})`);
      }
      // Rate limited, overloaded, or no free endpoint right now: try the next model.
      if (status === 429 || status === 404 || status >= 500) return { kind: 'busy', detail };
      throw new Error(`OpenRouter error with ${model}: ${detail}`);
    }

    const usedModel = body.model ?? model;
    const usage = {
      inputTokens: body.usage?.prompt_tokens ?? 0,
      outputTokens: body.usage?.completion_tokens ?? 0,
      costUsd: 0,
    };
    const choice = body.choices?.[0];
    if (choice?.finish_reason === 'length') {
      throw new Error('The reply was too long and was cut off. Try a shorter source.');
    }
    const output = parseJson(choice?.message?.content ?? '');
    // Free models sometimes ramble instead of answering in JSON: try the next one.
    if (output === undefined)
      return { kind: 'busy', detail: 'replied with something that was not JSON' };
    return { kind: 'done', result: { output, usage, model: usedModel } };
  }
}

/** OpenRouter's reason, including the upstream provider's message when it gives one. */
function errorDetail(status: number, body: ChatCompletion): string {
  const raw = body.error?.metadata?.raw;
  const upstream = typeof raw === 'string' ? raw : raw ? JSON.stringify(raw) : '';
  return [`${status}`, body.error?.message, upstream].filter(Boolean).join(' ').slice(0, 300);
}

/** The JSON object in a reply, tolerating code fences or a sentence around it. */
export function parseJson(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end <= start) return undefined;
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return undefined;
    }
  }
}
