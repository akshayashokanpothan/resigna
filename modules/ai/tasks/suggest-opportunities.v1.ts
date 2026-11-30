import { z } from 'zod/v4';
import type { AITask } from '../types';
import { ref, resolveRef } from './refs';

/**
 * Suggests design opportunities as "How might we…" statements from accepted
 * insights (roadmap Phase 6a). Each suggestion names the insights it comes
 * from, so it stays traceable to their evidence. A person accepts, edits or
 * dismisses it. No quotes are sent: the insights already carry their evidence.
 */

const input = z.object({
  /** Opportunities that already exist, so they aren't suggested again. */
  existing: z.array(z.string()).max(200),
  insights: z
    .array(
      z.object({
        id: z.string().uuid(),
        statement: z.string().min(1),
        themes: z.array(z.string()),
      }),
    )
    .min(1)
    .max(60),
});

const output = z.object({
  opportunities: z
    .array(
      z.object({
        statement: z
          .string()
          .min(1)
          .max(300)
          .describe('One "How might we…?" question that opens up solutions without naming one.'),
        insights: z
          .array(z.string())
          .min(1)
          .describe('Refs of the insights it comes from, e.g. ["I1"].'),
        why: z.string().min(1).max(400),
      }),
    )
    .max(30),
});

export type SuggestOpportunitiesInput = z.infer<typeof input>;
export type SuggestOpportunitiesOutput = z.infer<typeof output>;
type Suggestion = SuggestOpportunitiesOutput['opportunities'][number];

export const opportunityInsightIds = (s: Suggestion, i: SuggestOpportunitiesInput) => [
  ...new Set(
    s.insights.map((r) => resolveRef('I', i.insights, r)).filter((id): id is string => !!id),
  ),
];

export const suggestOpportunitiesV1: AITask<SuggestOpportunitiesInput, SuggestOpportunitiesOutput> =
  {
    id: 'suggest-opportunities',
    version: 1,
    tier: 'balanced',
    maxOutputTokens: 4000,
    description: 'Suggest "How might we" opportunities from accepted insights.',
    input,
    output,
    system: [
      'You help a UX researcher turn insights into design opportunities.',
      'For each insight (I1, I2…) that points to a problem worth solving, write one',
      '"How might we…?" question. Keep it open: it frames the problem for people,',
      'it does not prescribe a feature. Combine insights only when they describe the',
      'same problem. Cite only refs you were given. Do not repeat existing',
      'opportunities. Say briefly why, in plain words.',
    ].join('\n'),
    buildPrompt: (i) =>
      [
        i.existing.length ? `Existing opportunities:\n- ${i.existing.join('\n- ')}` : null,
        'Insights:',
        i.insights
          .map(
            (s, n) =>
              `[${ref('I', n)}] ${s.statement}${s.themes.length ? ` (themes: ${s.themes.join(', ')})` : ''}`,
          )
          .join('\n'),
      ]
        .filter(Boolean)
        .join('\n\n'),
    evidenceIds: () => [],
    citedEvidenceIds: () => [],
  };
