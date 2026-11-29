import type { AIProvider, AIProviderResult, AITask } from '../types';
import type { AnalyzeSourceInput } from '../tasks/analyze-source.v1';
import type { ExtractObservationsV2Input } from '../tasks/extract-observations.v2';
import type { SuggestTagsInput } from '../tasks/suggest-tags.v1';
import { ref } from '../tasks/refs';

/**
 * Calls no model. Returns simple, rule-based suggestions in the shape each
 * task expects, so the whole flow (run record, citations, review) can be tried
 * locally and in end-to-end tests without an API key or any cost. Turned on
 * only with AI_DEMO_PROVIDER=1. Its suggestions are clearly not insight.
 */
export class DemoAIProvider implements AIProvider {
  readonly id = 'demo';

  async runTask<I, O>(task: AITask<I, O>, input: I): Promise<AIProviderResult> {
    return {
      output: respond(task.id, input),
      usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 },
      model: 'demo-1',
    };
  }
}

const LABEL = /^[\p{L}\p{N} ._-]{1,40}:\s*/u;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g;

function firstSentence(text: string): string | null {
  const body = text.replace(LABEL, '').trim();
  const m = /^[^.!?]{12,300}[.!?]/u.exec(body);
  return m ? m[0] : body.length >= 12 && body.length <= 300 ? body : null;
}

function respond(taskId: string, input: unknown): unknown {
  if (taskId === 'analyze-source') {
    const i = input as AnalyzeSourceInput;
    const quotes = i.segments
      .map((s, n) => ({ s, n }))
      .filter(({ s }) => !s.isResearcher)
      .map(({ s, n }) => ({ n, quote: firstSentence(s.text) }))
      .filter((q): q is { n: number; quote: string } => !!q.quote)
      .slice(0, 5)
      .map(({ n, quote }) => ({
        segment: ref('S', n),
        quote,
        why: 'Demo suggestion: the first full sentence of a participant turn.',
      }));
    const personalData = i.segments.flatMap((s, n) =>
      [...s.text.matchAll(EMAIL)].map((m) => ({
        segment: ref('S', n),
        text: m[0],
        category: 'email' as const,
        why: 'Demo suggestion: looks like an email address.',
      })),
    );
    return { quotes, personalData };
  }
  if (taskId === 'extract-observations') {
    const i = input as ExtractObservationsV2Input;
    return {
      observations: i.evidence.slice(0, 3).map((e, n) => ({
        kind: 'behaviour',
        content: `Demo observation about: ${e.text.slice(0, 80)}`,
        why: 'Demo suggestion based on one piece of evidence.',
        evidence: [ref('E', n)],
      })),
    };
  }
  if (taskId === 'suggest-tags') {
    const i = input as SuggestTagsInput;
    return {
      tags: i.evidence.slice(0, 5).map((_, n) => ({
        evidence: ref('E', n),
        tag: i.existingTags[0]?.name ?? 'Demo tag',
        category: i.existingTags[0]?.category ?? 'custom',
        why: 'Demo suggestion.',
      })),
    };
  }
  throw new Error(`The demo provider has no answer for ${taskId}.`);
}
