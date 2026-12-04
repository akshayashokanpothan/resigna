import { z } from 'zod/v4';
import type { AIProvider, AIProviderResult, AIRepair, AITask, ModelTier } from '../types';
import { parseJson } from './openrouter.provider';

/**
 * Groq, a second free test engine next to OpenRouter. Groq speaks the OpenAI
 * chat completions API. Its free plan is tight (30 requests/min, 8K tokens/min,
 * 200K tokens/day), so this adapter keeps each request small (providers expose
 * maxInputChars, which the source reader uses to batch) and paces requests so a
 * run waits instead of failing on the per-minute token limit. Test engine only:
 * synthetic research data, never on production (see test-engine.ts).
 */

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

/** Free-plan models. Override with GROQ_MODEL_FAST / _BALANCED / _DEEP / _BACKUP. */
export const GROQ_DEFAULT_MODELS: Record<ModelTier, string> = {
  fast: 'openai/gpt-oss-120b',
  balanced: 'openai/gpt-oss-120b',
  deep: 'openai/gpt-oss-120b',
};
export const GROQ_DEFAULT_BACKUP = 'qwen/qwen3.8-27b';

/** Free plan: 8K tokens a minute. We plan for a little under it. */
export const GROQ_TOKENS_PER_MINUTE = 7_000;
/** About 2.5K tokens of source per request, leaving room for the prompt, schema and reply. */
export const GROQ_MAX_INPUT_CHARS = 9_000;
/** Output we budget for when pacing (the real cap is the task's). */
const EXPECTED_OUTPUT_TOKENS = 1_500;
/** Stay under the route's 120 s limit. */
export const GROQ_RUN_BUDGET_MS = 100_000;

/** Tokens used in the last minute, per server instance (best effort). */
export class TokenPacer {
  private ledger: { at: number; tokens: number }[] = [];
  constructor(
    private readonly perMinute = GROQ_TOKENS_PER_MINUTE,
    private readonly now: () => number = Date.now,
  ) {}

  private prune() {
    const cutoff = this.now() - 60_000;
    this.ledger = this.ledger.filter((e) => e.at > cutoff);
  }

  /** Milliseconds to wait before `tokens` fit in the window (0 = go now). */
  waitFor(tokens: number): number {
    this.prune();
    const need = Math.min(tokens, this.perMinute);
    let used = this.ledger.reduce((n, e) => n + e.tokens, 0);
    if (used + need <= this.perMinute) return 0;
    for (const e of this.ledger) {
      used -= e.tokens;
      if (used + need <= this.perMinute) return Math.max(0, e.at + 60_000 - this.now()) + 250;
    }
    return 60_000;
  }

  record(tokens: number) {
    this.ledger.push({ at: this.now(), tokens });
  }
}

const sharedPacer = new TokenPacer();

export interface GroqOptions {
  models?: Partial<Record<ModelTier, string>>;
  backup?: string | null;
  budgetMs?: number;
  fetch?: typeof fetch;
  pacer?: TokenPacer;
  /** For tests: replaces setTimeout-based waiting. */
  sleep?: (ms: number) => Promise<void>;
}

interface ChatCompletion {
  model?: string;
  choices?: { finish_reason?: string | null; message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  error?: { message?: string; type?: string; code?: string };
}

export class GroqProvider implements AIProvider {
  readonly id = 'groq';
  readonly name = 'Groq (test)';
  readonly free = true;
  readonly maxInputChars = GROQ_MAX_INPUT_CHARS;

  constructor(
    private readonly apiKey: string,
    private readonly options: GroqOptions = {},
  ) {}

  modelFor(tier: ModelTier): string {
    return this.options.models?.[tier] ?? GROQ_DEFAULT_MODELS[tier];
  }

  candidatesFor(tier: ModelTier): string[] {
    const backup = this.options.backup === undefined ? GROQ_DEFAULT_BACKUP : this.options.backup;
    return [...new Set([this.modelFor(tier), backup].filter((m): m is string => !!m))];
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
    const promptChars = messages.reduce((n, m) => n + m.content.length, 0);
    const estimate =
      Math.ceil(promptChars / 3.5) + Math.min(task.maxOutputTokens ?? 8000, EXPECTED_OUTPUT_TOKENS);
    if (estimate > GROQ_TOKENS_PER_MINUTE + 1_000) {
      throw new Error(
        `This request is too large for Groq's free plan (about ${estimate} tokens, limit 8K a minute). Try a shorter source.`,
      );
    }

    const pacer = this.options.pacer ?? sharedPacer;
    const sleep =
      this.options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const deadline = Date.now() + (this.options.budgetMs ?? GROQ_RUN_BUDGET_MS);
    const busy: string[] = [];

    for (const model of this.candidatesFor(task.tier)) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const wait = pacer.waitFor(estimate);
        if (wait > 0) {
          if (Date.now() + wait > deadline) {
            throw new Error(
              `Groq's free plan allows 8K tokens a minute, so this run had to wait too long. Try again in a minute. (${busy.join('; ')})`.slice(
                0,
                900,
              ),
            );
          }
          await sleep(wait);
        }
        const left = deadline - Date.now();
        if (left < 5_000) {
          throw new Error(
            `Groq took too long to answer. Try again in a minute. (${busy.join('; ')})`.slice(
              0,
              900,
            ),
          );
        }
        const res = await this.call(task, model, messages, left);
        pacer.record(res.tokens ?? estimate);
        if (res.kind === 'done') return res.result;
        busy.push(`${model}: ${res.detail}`);
        console.warn(`[groq] ${model} skipped: ${res.detail}`);
        // Rate limited with a short wait: once more on the same model.
        if (
          res.retryAfterMs !== undefined &&
          attempt === 0 &&
          Date.now() + res.retryAfterMs < deadline
        ) {
          await sleep(res.retryAfterMs);
          continue;
        }
        break;
      }
    }
    throw new Error(
      `Groq couldn't answer right now (busy, over the free daily limit, or not valid JSON). Try again in a few minutes. (${busy.join('; ')})`.slice(
        0,
        900,
      ),
    );
  }

  private async call<I, O>(
    task: AITask<I, O>,
    model: string,
    messages: { role: string; content: string }[],
    timeoutMs: number,
  ): Promise<
    | { kind: 'busy'; detail: string; retryAfterMs?: number; tokens?: number }
    | { kind: 'done'; result: AIProviderResult; tokens?: number }
  > {
    const doFetch = this.options.fetch ?? fetch;
    let response: Response;
    try {
      response = await doFetch(GROQ_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          max_tokens: Math.min(task.maxOutputTokens ?? 8000, 4000),
          temperature: 0.2,
          // Only the gpt-oss models take reasoning_effort.
          ...(model.startsWith('openai/gpt-oss')
            ? {
                reasoning_effort:
                  task.tier === 'fast' ? 'low' : task.tier === 'balanced' ? 'medium' : 'high',
              }
            : {}),
          messages,
          response_format: { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(Math.min(110_000, timeoutMs)),
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        return { kind: 'busy', detail: 'took too long to answer' };
      }
      throw new Error(
        `Couldn't reach Groq: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    const body = (await response.json().catch(() => ({}))) as ChatCompletion;
    if (!response.ok || body.error) {
      const status = response.status;
      const detail = `${status} ${body.error?.message ?? ''}`.trim().slice(0, 300);
      if (status === 401) throw new Error('Groq rejected the API key (GROQ_API_KEY).');
      if (status === 429) {
        const secs = Number(response.headers.get('retry-after'));
        return {
          kind: 'busy',
          detail,
          ...(Number.isFinite(secs) && secs > 0 && secs <= 30
            ? { retryAfterMs: secs * 1000 + 250 }
            : {}),
        };
      }
      // Unknown model, overloaded, or the model can't write the JSON: next model.
      if (status === 404 || status === 400 || status >= 500) return { kind: 'busy', detail };
      throw new Error(`Groq error with ${model}: ${detail}`);
    }

    const tokens = body.usage?.total_tokens;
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
    if (output === undefined)
      return { kind: 'busy', detail: 'replied with something that was not JSON', tokens };
    return { kind: 'done', tokens, result: { output, usage, model: body.model ?? model } };
  }
}
