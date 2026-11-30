import { z } from 'zod/v4';
import type { AITask } from '../types';
import { ref, resolveRef } from './refs';

/**
 * Research gaps and contradictions (roadmap Phase 5b). A gap is a research
 * question (or a theme) that little evidence touches yet: "strong evidence on
 * booking, little on cancellation". A contradiction is a theme whose quotes
 * disagree. Each card cites the quotes it rests on; the server counts them.
 */

const input = z.object({
  researchQuestions: z.array(z.string().min(1)).max(50),
  /** Participants in the project, for "1 of 5" counts. */
  totalParticipants: z.number().int().min(0),
  /** Accepted themes (refs T1, T2…) with the quotes behind them. */
  themes: z
    .array(
      z.object({
        id: z.string().uuid(),
        name: z.string().min(1),
        evidenceIds: z.array(z.string().uuid()),
      }),
    )
    .max(200),
  /** Topics that already have a gap or contradiction card (open or dismissed). */
  existingTopics: z.array(z.string()).max(500),
  /** Accepted evidence AI may read (refs E1, E2…). */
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
    .max(600),
});

const output = z.object({
  gaps: z
    .array(
      z.object({
        topic: z
          .string()
          .min(1)
          .max(120)
          .describe('The research question or theme that has too little evidence.'),
        theme: z
          .string()
          .nullable()
          .default(null)
          .describe('Ref of the theme when the gap is a thinly supported theme, e.g. "T2".'),
        why: z.string().min(1).max(400),
        supports: z
          .array(z.string())
          .describe('Refs of the few quotes that do touch it; empty if none.'),
      }),
    )
    .max(12),
  contradictions: z
    .array(
      z.object({
        theme: z.string().describe('Ref of the theme whose quotes disagree, e.g. "T1".'),
        why: z.string().min(1).max(400),
        supports: z.array(z.string()).min(1).describe('Refs of quotes on one side.'),
        contradicts: z.array(z.string()).min(1).describe('Refs of quotes on the other side.'),
      }),
    )
    .max(12),
});

export type FindGapsInput = z.infer<typeof input>;
export type FindGapsOutput = z.infer<typeof output>;

const ids = (i: FindGapsInput, refs: string[]) => [
  ...new Set(refs.map((r) => resolveRef('E', i.evidence, r)).filter((id): id is string => !!id)),
];

export const gapSupportIds = (g: FindGapsOutput['gaps'][number], i: FindGapsInput) =>
  ids(i, g.supports);
export const gapThemeId = (g: FindGapsOutput['gaps'][number], i: FindGapsInput) =>
  g.theme ? resolveRef('T', i.themes, g.theme) : null;
export const contradictionThemeId = (
  c: FindGapsOutput['contradictions'][number],
  i: FindGapsInput,
) => resolveRef('T', i.themes, c.theme);
export const contradictionSides = (
  c: FindGapsOutput['contradictions'][number],
  i: FindGapsInput,
) => {
  const supports = ids(i, c.supports);
  return { supports, contradicts: ids(i, c.contradicts).filter((id) => !supports.includes(id)) };
};

export const findGapsV1: AITask<FindGapsInput, FindGapsOutput> = {
  id: 'find-gaps',
  version: 1,
  tier: 'fast',
  maxOutputTokens: 6000,
  description: 'Find research questions with little evidence, and themes whose quotes disagree.',
  input,
  output,
  system: [
    'You help a UX researcher see what their research does not cover yet, and where it',
    'disagrees with itself. A gap is a research question that few accepted quotes (E1,',
    'E2…) touch, or a theme (T1, T2…) that rests on one person. A contradiction is a',
    'theme whose quotes disagree: some show a problem, others say it works well. Cite',
    'the quotes each card rests on, only refs you were given, and say why in one',
    'sentence. Skip existing topics. Participants are pseudonyms; never guess who they are.',
  ].join('\n'),
  buildPrompt: (i) =>
    [
      i.researchQuestions.length
        ? `Research questions:\n- ${i.researchQuestions.join('\n- ')}`
        : 'No research questions yet.',
      `Participants in the project: ${i.totalParticipants}`,
      i.existingTopics.length ? `Existing topics:\n- ${i.existingTopics.join('\n- ')}` : null,
      i.themes.length
        ? `Themes:\n${i.themes
            .map((t, n) => {
              const refs = t.evidenceIds
                .map((id) => i.evidence.findIndex((e) => e.id === id))
                .filter((k) => k >= 0)
                .map((k) => ref('E', k));
              return `[${ref('T', n)}] ${t.name} (quotes: ${refs.join(', ') || 'none'})`;
            })
            .join('\n')}`
        : null,
      'Quotes:',
      i.evidence
        .map((e, n) => `[${ref('E', n)}] ${e.participant ?? 'Unattributed'}: ${e.text}`)
        .join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n'),
  evidenceIds: (i) => i.evidence.map((e) => e.id),
  citedEvidenceIds: (o, i) => [
    ...new Set([
      ...o.gaps.flatMap((g) => gapSupportIds(g, i)),
      ...o.contradictions.flatMap((c) => {
        const s = contradictionSides(c, i);
        return [...s.supports, ...s.contradicts];
      }),
    ]),
  ],
};
