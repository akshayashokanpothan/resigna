import { z } from 'zod/v4';
import type { AITask } from '../types';
import { ref, resolveRef } from './refs';

/**
 * Pattern cards (roadmap Phase 4): topics that come up across several
 * interviews, before anyone has made a theme of them. Each pattern names its
 * topic, cites the quotes that show it (E1, E2…) and any that push back, and
 * says why. The server counts interviews and people from the cited quotes, so
 * "found in 3 of 4 interviews" never comes from the model. A person reviews the
 * evidence, makes a theme of it, investigates it or dismisses it.
 */

const input = z.object({
  studyGoal: z.string().nullable(),
  researchQuestions: z.array(z.string()),
  /** Topics that already have a theme or a card (open or dismissed), so they aren't suggested again. */
  existingTopics: z.array(z.string()).max(500),
  /** Accepted evidence AI may read, with the interview (source) it came from. */
  evidence: z
    .array(
      z.object({
        id: z.string().uuid(),
        sourceId: z.string().uuid(),
        participant: z.string().nullable(),
        text: z.string().min(1),
        tags: z.array(z.string()),
      }),
    )
    .min(2)
    .max(600),
});

const output = z.object({
  patterns: z
    .array(
      z.object({
        topic: z
          .string()
          .min(1)
          .max(120)
          .describe('The topic in one to four plain words, e.g. "late payments".'),
        why: z.string().min(1).max(400),
        supports: z
          .array(z.string())
          .min(2)
          .describe('Refs of quotes that show the pattern, from at least two interviews.'),
        contradicts: z
          .array(z.string())
          .describe('Refs of quotes on the same topic that push back; empty if none.'),
      }),
    )
    .max(12),
});

export type DetectPatternsInput = z.infer<typeof input>;
export type DetectPatternsOutput = z.infer<typeof output>;
type Pattern = DetectPatternsOutput['patterns'][number];

const ids = (i: DetectPatternsInput, refs: string[]) => [
  ...new Set(refs.map((r) => resolveRef('E', i.evidence, r)).filter((id): id is string => !!id)),
];

export const patternSupportIds = (p: Pattern, i: DetectPatternsInput) => ids(i, p.supports);
export const patternContradictIds = (p: Pattern, i: DetectPatternsInput) => {
  const supports = new Set(patternSupportIds(p, i));
  return ids(i, p.contradicts).filter((id) => !supports.has(id));
};

export const detectPatternsV1: AITask<DetectPatternsInput, DetectPatternsOutput> = {
  id: 'detect-patterns',
  version: 1,
  tier: 'fast',
  maxOutputTokens: 6000,
  description: 'Find topics that come up across several interviews, citing the quotes.',
  input,
  output,
  system: [
    'You help a UX researcher spot patterns early: topics that come up in several',
    'interviews. Each quote (E1, E2…) says which interview it came from. Name each',
    'pattern by its topic in a few plain words, cite the quotes that show it from at',
    'least two different interviews, and any quotes on the same topic that push back.',
    'Say why in one sentence. A pattern is not a conclusion: describe what comes up,',
    'not what it means. Cite only refs you were given. Skip existing topics.',
    'Participants are pseudonyms; never guess who they are.',
  ].join('\n'),
  buildPrompt: (i) => {
    const interview = new Map<string, string>();
    for (const e of i.evidence)
      if (!interview.has(e.sourceId)) interview.set(e.sourceId, ref('I', interview.size));
    return [
      i.studyGoal ? `Study goal: ${i.studyGoal}` : null,
      i.researchQuestions.length
        ? `Research questions:\n- ${i.researchQuestions.join('\n- ')}`
        : null,
      i.existingTopics.length ? `Existing topics:\n- ${i.existingTopics.join('\n- ')}` : null,
      'Quotes:',
      i.evidence
        .map(
          (e, n) =>
            `[${ref('E', n)}] interview ${interview.get(e.sourceId)}, ${e.participant ?? 'unattributed'}: ${e.text}${
              e.tags.length ? ` (tags: ${e.tags.join(', ')})` : ''
            }`,
        )
        .join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n');
  },
  evidenceIds: (i) => i.evidence.map((e) => e.id),
  citedEvidenceIds: (o, i) =>
    o.patterns.flatMap((p) => [...patternSupportIds(p, i), ...patternContradictIds(p, i)]),
};
