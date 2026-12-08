import { z } from 'zod/v4';
import type { AITask } from '../types';
import { isMeaningful, MEANINGFUL_MESSAGE } from './meaningful';
import { ref, resolveRef } from './refs';

/**
 * Suggests tags for a source's accepted evidence: the project's existing tags
 * first, a new tag only when none fits. Each suggestion is one tag on one
 * piece of evidence, with a reason; a person accepts or dismisses it.
 */

export const TAG_CATEGORIES = [
  'theme',
  'pain_point',
  'need',
  'behaviour',
  'emotion',
  'persona_trait',
  'journey_stage',
  'custom',
] as const;

const input = z.object({
  studyGoal: z.string().nullable(),
  existingTags: z.array(z.object({ name: z.string(), category: z.enum(TAG_CATEGORIES) })).max(300),
  evidence: z
    .array(
      z.object({
        id: z.string().uuid(),
        text: z.string().min(1),
        tags: z.array(z.string()),
      }),
    )
    .min(1)
    .max(200),
});

const output = z.object({
  tags: z
    .array(
      z.object({
        evidence: z.string().describe('Ref of the evidence, e.g. "E3".'),
        tag: z.string().min(1).max(60).describe('An existing tag name, or a short new one.'),
        category: z.enum(TAG_CATEGORIES),
        why: z.string().min(1).max(200).refine(isMeaningful, MEANINGFUL_MESSAGE),
      }),
    )
    .max(120),
});

export type SuggestTagsInput = z.infer<typeof input>;
export type SuggestTagsOutput = z.infer<typeof output>;

export const evidenceIdOfTag = (t: SuggestTagsOutput['tags'][number], i: SuggestTagsInput) =>
  resolveRef('E', i.evidence, t.evidence);

export const suggestTagsV1: AITask<SuggestTagsInput, SuggestTagsOutput> = {
  id: 'suggest-tags',
  version: 1,
  tier: 'fast',
  maxOutputTokens: 8000,
  description: 'Suggest tags for evidence, reusing the project’s tags where they fit.',
  input,
  output,
  isEmpty: (o) => o.tags.length === 0,
  system: [
    'You help a UX researcher tag qualitative evidence so it can be found and grouped.',
    'For each piece of evidence (E1, E2…) suggest at most three tags that describe it.',
    "Reuse the project's existing tags whenever one fits, spelled exactly as given.",
    'Create a new tag only when none fits; keep new tags short (one to three words),',
    'general enough to apply to other evidence, and in sentence case.',
    'When the project has no tags yet, prefer these starter tags: Pain point, Need, Workaround,',
    'Goal, Confusion, Delight, Trust, Cost, Time, Collaboration, Tooling, Onboarding.',
    'Example: evidence "I copy last month\'s invoice and change the dates by hand" gets the tag',
    '"Workaround" (category behaviour), with a one-sentence why.',
    'Do not suggest a tag the evidence already has. Cite only refs you were given.',
  ].join('\n'),
  buildPrompt: (i) =>
    [
      i.studyGoal ? `Study goal: ${i.studyGoal}` : null,
      i.existingTags.length
        ? `Existing tags:\n${i.existingTags.map((t) => `- ${t.name} (${t.category})`).join('\n')}`
        : 'Existing tags: none yet',
      'Evidence:',
      i.evidence
        .map(
          (e, n) =>
            `[${ref('E', n)}] ${e.text}${e.tags.length ? `  (already tagged: ${e.tags.join(', ')})` : ''}`,
        )
        .join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n'),
  evidenceIds: (i) => i.evidence.map((e) => e.id),
  citedEvidenceIds: (o, i) =>
    o.tags.map((t) => evidenceIdOfTag(t, i)).filter((id): id is string => !!id),
};
