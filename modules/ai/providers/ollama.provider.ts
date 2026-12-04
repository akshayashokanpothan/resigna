import { z } from 'zod/v4';
import type { AIProvider, AIProviderResult, AIRepair, AITask, ModelTier } from '../types';
import { parseJson } from './openrouter.provider';

/**
 * Ollama, a local test engine for development and prompt experiments. It runs
 * models on your own computer and speaks the OpenAI chat completions API, so
 * nothing leaves your machine: real research data is acceptable here, and only
 * here. On your computer it needs nothing. On Vercel Preview (BA) it is allowed only through an https tunnel guarded by Cloudflare Access (see test-engine.ts); never on production.
 */

export const OLLAMA_DEFAULT_BASE_URL = 'http://localhost:11434/v1';
/** Override with OLLAMA_MODEL (every tier) or OLLAMA_MODEL_FAST / _BALANCED / _DEEP. */
export const OLLAMA_DEFAULT_MODEL = 'gemma4:26b';
/**
 * Small requests keep a local model quick. The run pipeline cuts any provider call
 * off at 105 s (PROVIDER_DEADLINE_MS), and a laptop CPU writes about 10 to 30 tokens
 * per second, so one request must stay small enough to be answered well inside that.
 */
export const OLLAMA_MAX_INPUT_CHARS = 1_200;
/** Just under the pipeline's 105 s deadline, so a request that is too slow is cancelled and Ollama stops working on it. */
const REQUEST_TIMEOUT_MS = 100_000;
/** Cap on the reply length: short replies keep a laptop-sized model inside the timeout. */
const MAX_OUTPUT_TOKENS = 1_200;

export interface OllamaOptions {
  baseUrl?: string;
  model?: string;
  /** Cloudflare Access service token, when Ollama sits behind a tunnel. */
  access?: { clientId: string; clientSecret: string };
  models?: Partial<Record<ModelTier, string>>;
  fetch?: typeof fetch;
}

interface ChatCompletion {
  model?: string;
  choices?: { finish_reason?: string | null; message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string } | string;
}

export class OllamaProvider implements AIProvider {
  readonly id = 'ollama';
  readonly name = 'Ollama (local)';
  readonly free = true;
  readonly maxInputChars = OLLAMA_MAX_INPUT_CHARS;

  constructor(private readonly options: OllamaOptions = {}) {}

  modelFor(tier: ModelTier): string {
    return this.options.models?.[tier] ?? this.options.model ?? OLLAMA_DEFAULT_MODEL;
  }

  async runTask<I, O>(task: AITask<I, O>, input: I, repair?: AIRepair): Promise<AIProviderResult> {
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
              content: `That reply did not match the schema: ${repair.error}\nReply again with one corrected JSON object only.`,
            },
          ]
        : []),
    ];
    const model = this.modelFor(task.tier);
    const base = (this.options.baseUrl ?? OLLAMA_DEFAULT_BASE_URL).replace(/\/+$/, '');
    const doFetch = this.options.fetch ?? fetch;

    const send = (format: unknown) =>
      doFetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.options.access
            ? {
                'CF-Access-Client-Id': this.options.access.clientId,
                'CF-Access-Client-Secret': this.options.access.clientSecret,
              }
            : {}),
        },
        body: JSON.stringify({
          model,
          max_tokens: Math.min(task.maxOutputTokens ?? 8000, MAX_OUTPUT_TOKENS),
          // Thinking models (qwen3, deepseek-r1) write a long hidden reasoning first,
          // which is too slow here. gpt-oss only accepts low/medium/high.
          ...(/gpt-oss/i.test(model) ? { reasoning_effort: 'low' } : { reasoning_effort: 'none' }),
          temperature: 0.2,
          messages,
          response_format: format,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

    let response: Response;
    try {
      // The schema constrains the output (Ollama enforces it while generating),
      // which matters most for small local models. Older servers may refuse it.
      response = await send({
        type: 'json_schema',
        json_schema: { name: task.id.replace(/[^a-zA-Z0-9_-]/g, '_'), strict: true, schema },
      });
      if (response.status === 400) response = await send({ type: 'json_object' });
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new Error(`Ollama took too long to answer with ${model}. Try a smaller model.`);
      }
      throw new Error(
        `Couldn't reach Ollama at ${base}. Is it running (ollama serve) and is ${model} pulled?`,
      );
    }

    const body = (await response.json().catch(() => ({}))) as ChatCompletion;
    if (!response.ok || body.error) {
      const detail = typeof body.error === 'string' ? body.error : (body.error?.message ?? '');
      if (response.status === 404) {
        throw new Error(`Ollama doesn't have ${model}. Run: ollama pull ${model}`);
      }
      throw new Error(`Ollama error (${response.status}): ${detail}`.slice(0, 300));
    }

    const choice = body.choices?.[0];
    if (choice?.finish_reason === 'length') {
      throw new Error('The reply was too long and was cut off. Try a shorter source.');
    }
    const output = parseJson(choice?.message?.content ?? '');
    if (output === undefined) throw new Error(`${model} replied with something that was not JSON.`);
    return {
      output,
      usage: {
        inputTokens: body.usage?.prompt_tokens ?? 0,
        outputTokens: body.usage?.completion_tokens ?? 0,
        costUsd: 0,
      },
      model: body.model ?? model,
    };
  }
}
