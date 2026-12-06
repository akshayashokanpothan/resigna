import { z } from 'zod/v4';
import type { AITask } from '../types';
import { ref, resolveRef } from './refs';

/**
 * Suggests observations from a source's accepted evidence. v2 cites evidence
 * by short ref (E1, E2…) instead of UUID. Every suggestion cites the evidence
 * it rests on and says why; nothing is saved without a person accepting it.
 */

const KINDS = [
  'behaviour',
  'pain_point',
  'need',
  'goal',
  'motivation',
  'expectation',
  'other',
] as const;

const input = z.object({
  studyGoal: z.string().nullable(),
  researchQuestions: z.array(z.string()),
  /** Observations that already exist, so the model doesn't repeat them. */
  existing: z.array(z.string()).max(200),
  evidence: z
    .array(
      z.object({
        id: z.string().uuid(),
        participant: z.string().nullable(),
        text: z.string().min(1),
      }),
    )
    .min(1)
    .max(200),
  /**
   * The researcher's own notes on the interview. Context only: they can colour how an
   * observation is worded but are never evidence and can't be cited.
   */
  notes: z
    .array(z.object({ at: z.string().nullable(), text: z.string().min(1) }))
    .max(100)
    .optional(),
});

const output = z.object({
  observations: z
    .array(
      z.object({
        kind: z.enum(KINDS),
        content: z
          .string()
          .min(1)
          .max(400)
          .describe('One plain sentence describing what was noticed, not a recommendation.'),
        why: z.string().min(1).max(400),
        evidence: z
          .array(z.string())
          .min(1)
          .describe('Refs of the evidence this rests on, e.g. ["E2", "E5"].'),
        usedNotes: z
          .boolean()
          .optional()
          .describe('True only when the researcher notes shaped this observation.'),
      }),
    )
    .max(25),
});

export type ExtractObservationsV2Input = z.infer<typeof input>;
export type ExtractObservationsV2Output = z.infer<typeof output>;

/** The evidence ids an observation cites, ignoring refs the input didn't have. */
export function observationEvidenceIds(
  o: ExtractObservationsV2Output['observations'][number],
  i: ExtractObservationsV2Input,
): string[] {
  return [
    ...new Set(
      o.evidence.map((r) => resolveRef('E', i.evidence, r)).filter((id): id is string => !!id),
    ),
  ];
}

export const extractObservationsV2: AITask<
  ExtractObservationsV2Input,
  ExtractObservationsV2Output
> = {
  id: 'extract-observations',
  version: 2,
  tier: 'fast',
  maxOutputTokens: 8000,
  description: 'Suggest observations grounded in evidence, each citing its evidence.',
  input,
  output,
  system: [
    'You help a UX researcher organise qualitative research.',
    'From the evidence (E1, E2…), suggest observations: things noticed in the data, in',
    'plain words. An observation describes a behaviour, pain point, need, goal, motivation',
    'or expectation. It is not a conclusion, an insight or a design recommendation.',
    'Each observation cites the evidence refs it rests on; cite only refs you were given,',
    'and only evidence that really supports it. One evidence can support several',
    "observations. Researcher notes, when given, are the researcher's own remarks: use them",
    'only as context to understand the evidence, never cite them, never treat them as what',
    'a participant said, and never suggest an observation the evidence does not support.',
    'Set usedNotes true only when a note really shaped an observation.',
    'Do not repeat existing observations. Participants are pseudonyms;',
    'never guess who they are. Return an empty list when nothing fits.',
  ].join('\n'),
  buildPrompt: (i) =>
    [
      i.studyGoal ? `Study goal: ${i.studyGoal}` : null,
      i.researchQuestions.length
        ? `Research questions:\n- ${i.researchQuestions.join('\n- ')}`
        : null,
      i.existing.length ? `Existing observations:\n- ${i.existing.join('\n- ')}` : null,
      i.notes?.length
        ? `Researcher notes (context only, not evidence):\n${i.notes
            .map((n) => `- ${n.at ? `[${n.at}] ` : ''}${n.text}`)
            .join('\n')}`
        : null,
      'Evidence:',
      i.evidence
        .map((e, n) => `[${ref('E', n)}] ${e.participant ?? 'Unattributed'}: ${e.text}`)
        .join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n'),
  evidenceIds: (i) => i.evidence.map((e) => e.id),
  citedEvidenceIds: (o, i) => o.observations.flatMap((obs) => observationEvidenceIds(obs, i)),
};
