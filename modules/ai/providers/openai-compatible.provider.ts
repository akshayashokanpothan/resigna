import { z } from 'zod/v4';
import type { AIProvider, AIProviderResult, AIRepair, AITask, AIUsage, ModelTier } from '../types';

/**
 * One adapter for every engine that speaks the OpenAI chat completions API:
 * Sarvam, OpenAI and Gemini (through Google's OpenAI-compatible endpoint). Each
 * is a preset (see presets below) with its own base URL, models and prices.
 * Claude has its own adapter (anthropic.provider.ts).
 */

export interface OpenAICompatiblePreset {
  id: string;
  /** Shown in progress steps and in Settings. */
  name: string;
  /** Full URL of the chat completions endpoint. */
  endpoint: string;
  /** Header name for the key; the default is Authorization: Bearer. */
  keyHeader?: string;
  models: Record<ModelTier, string>;
  /** US dollars per million tokens, to count each run toward the monthly limit. */
  priceUsdPerMTok: { input: number; output: number };
  /** Models that think first need this to answer inside the run deadline. */
  reasoning: 'none-with-null' | 'none-with-string' | 'unsupported';
  /** Cap on the reply length. */
  maxOutputTokens: number;
  /** Characters of source text per request, if the engine needs less than the default. */
  maxInputChars?: number;
}

const INR_PER_USD = 88;

export const SARVAM_PRESET: OpenAICompatiblePreset = {
  id: 'sarvam',
  // Shown to people (progress steps, errors): Sarvam runs Motif behind the scenes.
  name: 'Motif',
  endpoint: 'https://api.sarvam.ai/v2/chat/completions',
  keyHeader: 'api-subscription-key',
  // sarvam-105b is the main model. Compare others with SARVAM_MODEL_* (docs.sarvam.ai/api/token-factory).
  models: { fast: 'sarvam-105b', balanced: 'sarvam-105b', deep: 'sarvam-105b' },
  // Introductory rates: Rs10 per million input tokens, Rs25 per million output.
  priceUsdPerMTok: { input: 10 / INR_PER_USD, output: 25 / INR_PER_USD },
  reasoning: 'none-with-null',
  maxOutputTokens: 4_096,
};

export const OPENAI_PRESET: OpenAICompatiblePreset = {
  id: 'openai',
  name: 'OpenAI',
  endpoint: 'https://api.openai.com/v1/chat/completions',
  models: { fast: 'gpt-5-mini', balanced: 'gpt-5', deep: 'gpt-5' },
  priceUsdPerMTok: { input: 1.25, output: 10 },
  reasoning: 'unsupported',
  maxOutputTokens: 8_000,
};

export const GEMINI_PRESET: OpenAICompatiblePreset = {
  id: 'gemini',
  name: 'Gemini',
  endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  models: { fast: 'gemini-2.5-flash', balanced: 'gemini-2.5-pro', deep: 'gemini-2.5-pro' },
  priceUsdPerMTok: { input: 1.25, output: 10 },
  reasoning: 'unsupported',
  maxOutputTokens: 8_000,
};

/** The reply goes on the provider's clock: the run pipeline stops at 105 s. */
const REQUEST_TIMEOUT_MS = 100_000;

export interface OpenAICompatibleOptions {
  models?: Partial<Record<ModelTier, string>>;
  fetch?: typeof fetch;
}

interface ChatCompletion {
  model?: string;
  choices?: { finish_reason?: string | null; message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string } | string;
}

export class OpenAICompatibleProvider implements AIProvider {
  readonly id: string;
  readonly name: string;
  /** Paid engines count toward the monthly limit; a weaker reply gets one repair try. */
  readonly repairs = true;
  readonly maxInputChars?: number;

  constructor(
    private readonly preset: OpenAICompatiblePreset,
    private readonly apiKey: string,
    private readonly options: OpenAICompatibleOptions = {},
  ) {
    this.id = preset.id;
    this.name = preset.name;
    this.maxInputChars = preset.maxInputChars;
  }

  modelFor(tier: ModelTier): string {
    return this.options.models?.[tier] ?? this.preset.models[tier];
  }

  async runTask<I, O>(task: AITask<I, O>, input: I, repair?: AIRepair): Promise<AIProviderResult> {
    const { preset } = this;
    const schema = z.toJSONSchema(task.output as z.ZodType, { target: 'draft-7' });
    const messages = [
      {
        role: 'system',
        content: `${task.system}\n\nReply with one JSON object only, no prose and no code fences. It must match this JSON schema:\n${JSON.stringify(schema)}`,
      },
      { role: 'user', content: task.buildPrompt(input) },
      ...(repair
        ? [
            { role: 'assistant', content: JSON.stringify(repair.previous).slice(0, 6000) },
            {
              role: 'user',
              content: repair.empty
                ? 'That reply listed nothing, but the input does hold material to work from. Look again and reply with one JSON object that lists what you find.'
                : `That reply did not match the schema: ${repair.error}\nReply again with one corrected JSON object only.`,
            },
          ]
        : []),
    ];
    const model = this.modelFor(task.tier);
    const doFetch = this.options.fetch ?? fetch;

    const send = (format: unknown) =>
      doFetch(preset.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(preset.keyHeader
            ? { [preset.keyHeader]: this.apiKey }
            : { Authorization: `Bearer ${this.apiKey}` }),
        },
        body: JSON.stringify({
          model,
          max_tokens: Math.min(
            task.maxOutputTokens ?? preset.maxOutputTokens,
            preset.maxOutputTokens,
          ),
          temperature: 0.2,
          // Thinking first is slow and its tokens count toward the cap.
          ...(preset.reasoning === 'none-with-null' ? { reasoning_effort: null } : {}),
          messages,
          response_format: format,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

    let response: Response;
    try {
      // Ask for the task's JSON schema; an engine that refuses it gets plain JSON mode.
      response = await send({
        type: 'json_schema',
        json_schema: { name: task.id.replace(/[^a-zA-Z0-9_-]/g, '_'), strict: true, schema },
      });
      if (response.status === 400) response = await send({ type: 'json_object' });
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new Error(`${preset.name} took too long to answer with ${model}.`);
      }
      throw new Error(`Couldn't reach ${preset.name}.`);
    }

    const body = (await response.json().catch(() => ({}))) as ChatCompletion;
    const usage = this.usageOf(body);
    if (!response.ok || body.error) {
      const detail = typeof body.error === 'string' ? body.error : (body.error?.message ?? '');
      if (response.status === 401 || response.status === 403) {
        throw new Error(
          `${preset.name} refused the API key (${response.status}). Check it in Vercel.`,
        );
      }
      if (response.status === 404) throw new Error(`${preset.name} has no model called ${model}.`);
      if (response.status === 429 || response.status === 503) {
        throw new Error(`${preset.name} is busy (${response.status}). Try again in a moment.`);
      }
      throw new Error(`${preset.name} error (${response.status}): ${detail}`.slice(0, 300));
    }

    const choice = body.choices?.[0];
    if (choice?.finish_reason === 'length') {
      throw new ProviderError(
        'The reply was too long and was cut off. Try a shorter source.',
        usage,
        body.model ?? model,
      );
    }
    const output = parseJson(choice?.message?.content ?? '');
    if (output === undefined) {
      throw new ProviderError(
        `${body.model ?? model} replied with something that was not JSON.`,
        usage,
        body.model ?? model,
      );
    }
    return { output, usage, model: body.model ?? model };
  }

  private usageOf(body: ChatCompletion): AIUsage {
    const inputTokens = body.usage?.prompt_tokens ?? 0;
    const outputTokens = body.usage?.completion_tokens ?? 0;
    const { input, output } = this.preset.priceUsdPerMTok;
    return {
      inputTokens,
      outputTokens,
      costUsd: (inputTokens * input + outputTokens * output) / 1_000_000,
    };
  }
}

/** A failure that still cost money: the pipeline records the usage. */
class ProviderError extends Error {
  constructor(
    message: string,
    readonly usage: AIUsage,
    readonly model: string,
  ) {
    super(message);
  }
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
