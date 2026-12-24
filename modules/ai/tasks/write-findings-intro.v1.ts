import { z } from 'zod/v4';
import type { AITask } from '../types';

/**
 * Writes the introduction of a findings page (Phase 10b) from insights a person accepted. It
 * sees no quotes and changes none: the insights stay as they are. Rules check the text before
 * it is used (acceptIntro in modules/agent), and the plain introduction is always kept.
 */

const input = z.object({
  study: z.string().min(1),
  /** What the research is for, from the study or the brief. */
  goal: z.string().nullable(),
  insights: z
    .array(
      z.object({
        statement: z.string().min(1),
        people: z.number().int().min(0),
        /** Quotes that push back on it. */
        contradicting: z.number().int().min(0),
      }),
    )
    .min(1)
    .max(30),
});

const output = z.object({
  intro: z
    .string()
    .min(1)
    .max(900)
    .describe('Two to four plain sentences that sum up the findings.'),
});

export type WriteFindingsIntroInput = z.infer<typeof input>;
export type WriteFindingsIntroOutput = z.infer<typeof output>;

export const writeFindingsIntroV1: AITask<WriteFindingsIntroInput, WriteFindingsIntroOutput> = {
  id: 'write-findings-intro',
  version: 1,
  tier: 'balanced',
  maxOutputTokens: 2000,
  description: 'Write a short introduction for a findings page from accepted insights.',
  input,
  output,
  system: [
    'You write the introduction of a research findings page for a busy reader.',
    'Write two to four short, plain sentences. Start with the strongest finding.',
    'Use only the findings you are given. Add no cause, advice, opinion or new fact.',
    'Never make a finding stronger than it is written: do not turn "some" into "most", or',
    'people into everyone. If quotes push back on a finding, say that not everyone agrees.',
    'Do not count findings, interviews or people unless the number is in a finding.',
    'Do not quote anyone and use no quotation marks, headings, lists or participant codes.',
  ].join('\n'),
  buildPrompt: (i) =>
    [
      `Study: ${i.study}`,
      i.goal ? `What the research is for: ${i.goal}` : null,
      'Findings, strongest first:',
      i.insights
        .map(
          (f, n) =>
            `${n + 1}. ${f.statement}${f.contradicting ? ` (quotes that push back: ${f.contradicting})` : ''}`,
        )
        .join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n'),
  evidenceIds: () => [],
  citedEvidenceIds: () => [],
};
