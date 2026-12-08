import { z } from 'zod/v4';
import type { AITask } from '../types';
import { ref, resolveRef } from './refs';

/**
 * Ask your research. A researcher's question, with the accepted quotes (E1,
 * E2…) that matched it. The model writes a short answer as sentences, each
 * citing quote refs. It never writes quote text, counts or percentages: the
 * server joins the quote text from the database and works out the counts.
 */

const input = z.object({
  question: z.string().min(1).max(1000),
  evidence: z
    .array(
      z.object({
        id: z.string().uuid(),
        sourceId: z.string().uuid(),
        participant: z.string().nullable(),
        text: z.string().min(1),
      }),
    )
    .min(1)
    .max(40),
});

const output = z.object({
  sentences: z
    .array(
      z.object({
        text: z.string().min(1).max(400),
        refs: z.array(z.string()).default([]),
      }),
    )
    .max(8),
});

export type AnswerQuestionInput = z.infer<typeof input>;
export type AnswerQuestionOutput = z.infer<typeof output>;

export const answerEvidenceId = (i: AnswerQuestionInput, r: string) =>
  resolveRef('E', i.evidence, r);

export const answerQuestionV1: AITask<AnswerQuestionInput, AnswerQuestionOutput> = {
  id: 'answer-question',
  version: 1,
  tier: 'balanced',
  maxOutputTokens: 1500,
  description:
    'Answer a researcher’s question in a few cited sentences using only the given quotes.',
  input,
  output,
  system: [
    'You answer a UX researcher’s question using only the quotes you are given (E1, E2…).',
    'Write 2 to 6 short sentences. Every sentence must cite the quotes that support it in',
    '"refs", using only the refs you were given. Say only what the quotes say; do not add',
    'advice, causes or background. Never write numbers, counts or percentages, and never copy',
    'a quote word for word: paraphrase in plain words, the quotes are shown next to your',
    'sentences. If the quotes disagree, say so. If they do not answer the question, return an',
    'empty list of sentences. Participants are pseudonyms; never guess who they are.',
  ].join('\n'),
  buildPrompt: (i) =>
    [
      `Question: ${i.question}`,
      'Quotes:',
      i.evidence
        .map((e, n) => `[${ref('E', n)}] ${e.participant ?? 'Unattributed'}: ${e.text}`)
        .join('\n'),
    ].join('\n\n'),
  evidenceIds: (i) => i.evidence.map((e) => e.id),
  citedEvidenceIds: (o, i) => [
    ...new Set(
      o.sentences.flatMap((s) =>
        s.refs.map((r) => answerEvidenceId(i, r)).filter((id): id is string => !!id),
      ),
    ),
  ],
};
