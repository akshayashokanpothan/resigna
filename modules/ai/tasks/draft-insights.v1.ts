import { z } from 'zod/v4';
import type { AITask } from '../types';
import { ref, resolveRef } from './refs';

/**
 * Drafts insights from accepted themes (roadmap Phase 4b). Each draft states
 * a finding in plain words, cites the quotes that support it and any that
 * push back, and gives a confidence level with its basis, never a bare score.
 * A person accepts, edits or dismisses it.
 */

const input = z.object({
  studyGoal: z.string().nullable(),
  /** Participants in the project, for "N of M" counts. */
  totalParticipants: z.number().int().min(0),
  /** Insights that already exist, so they aren't drafted again. */
  existing: z.array(z.string()).max(200),
  /** Accepted evidence AI may read; themes and citations point into this list. */
  evidence: z
    .array(
      z.object({
        id: z.string().uuid(),
        participant: z.string().nullable(),
        text: z.string().min(1),
      }),
    )
    .min(1)
    .max(400),
  themes: z
    .array(
      z.object({
        id: z.string().uuid(),
        name: z.string().min(1),
        observations: z.array(z.string()).min(1),
        evidenceIds: z.array(z.string().uuid()).min(1),
      }),
    )
    .min(1)
    .max(40),
});

const output = z.object({
  insights: z
    .array(
      z.object({
        statement: z
          .string()
          .min(1)
          .max(400)
          .describe('One plain sentence stating the finding, not a recommendation.'),
        themes: z.array(z.string()).min(1).describe('Refs of the themes, e.g. ["T1"].'),
        supports: z.array(z.string()).min(1).describe('Refs of supporting quotes, e.g. ["E2"].'),
        contradicts: z
          .array(z.string())
          .describe('Refs of quotes that push back on the finding; empty if none.'),
        confidence: z.enum(['low', 'medium', 'high']),
        confidenceBasis: z
          .string()
          .min(1)
          .max(300)
          .describe('Why this confidence: how many people and quotes, and what pushes back.'),
        why: z.string().min(1).max(400),
      }),
    )
    .max(20),
});

export type DraftInsightsInput = z.infer<typeof input>;
export type DraftInsightsOutput = z.infer<typeof output>;
type Draft = DraftInsightsOutput['insights'][number];

const ids = (prefix: string, items: readonly { id: string }[], refs: string[]) => [
  ...new Set(refs.map((r) => resolveRef(prefix, items, r)).filter((id): id is string => !!id)),
];

export const insightThemeIds = (d: Draft, i: DraftInsightsInput) => ids('T', i.themes, d.themes);
export const insightSupportIds = (d: Draft, i: DraftInsightsInput) =>
  ids('E', i.evidence, d.supports);
export const insightContradictIds = (d: Draft, i: DraftInsightsInput) =>
  ids('E', i.evidence, d.contradicts).filter((id) => !insightSupportIds(d, i).includes(id));

export const draftInsightsV1: AITask<DraftInsightsInput, DraftInsightsOutput> = {
  id: 'draft-insights',
  version: 1,
  tier: 'deep',
  maxOutputTokens: 8000,
  description: 'Draft insights from themes, citing supporting and contradicting quotes.',
  input,
  output,
  system: [
    'You help a UX researcher turn themes into insights: interpreted findings about people.',
    'For each theme (T1, T2…) that supports one, draft an insight in one plain sentence.',
    'Say how many participants it rests on when you can ("3 of 5 participants…").',
    'Cite the quotes (E1, E2…) that support it, and any quotes that push back on it.',
    'Give a confidence level (low, medium or high) and its basis: how many people and',
    'quotes, and what pushes back. Never overstate; a few quotes from one person is low.',
    'An insight is not a recommendation. Cite only refs you were given. Do not repeat',
    'existing insights. Participants are pseudonyms; never guess who they are.',
  ].join('\n'),
  buildPrompt: (i) => {
    const refOf = new Map(i.evidence.map((e, n) => [e.id, ref('E', n)]));
    return [
      i.studyGoal ? `Study goal: ${i.studyGoal}` : null,
      `Participants in the project: ${i.totalParticipants}`,
      i.existing.length ? `Existing insights:\n- ${i.existing.join('\n- ')}` : null,
      'Themes:',
      i.themes
        .map((t, n) =>
          [
            `[${ref('T', n)}] ${t.name}`,
            ...t.observations.map((o) => `  observation: ${o}`),
            `  quotes: ${t.evidenceIds
              .map((id) => refOf.get(id))
              .filter(Boolean)
              .join(', ')}`,
          ].join('\n'),
        )
        .join('\n'),
      'Quotes:',
      i.evidence
        .map((e, n) => `[${ref('E', n)}] ${e.participant ?? 'Unattributed'}: ${e.text}`)
        .join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n');
  },
  evidenceIds: (i) => i.evidence.map((e) => e.id),
  citedEvidenceIds: (o, i) =>
    o.insights.flatMap((d) => [...insightSupportIds(d, i), ...insightContradictIds(d, i)]),
};
