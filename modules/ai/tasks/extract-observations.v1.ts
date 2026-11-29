import { z } from 'zod/v4';
import type { AITask } from '../types';

/**
 * First task shape (used in Phase 4): suggest observations from evidence.
 * Every suggestion cites the evidence ids it rests on and says why; nothing
 * is saved without a person accepting it.
 */

const input = z.object({
  studyGoal: z.string().nullable(),
  researchQuestions: z.array(z.string()),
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
});

const output = z.object({
  observations: z
    .array(
      z.object({
        kind: z.enum([
          'behaviour',
          'pain_point',
          'need',
          'goal',
          'motivation',
          'expectation',
          'other',
        ]),
        content: z.string().min(1).max(2000),
        rationale: z.string().min(1).max(1000),
        evidenceIds: z.array(z.string().uuid()).min(1),
      }),
    )
    .max(50),
});

export type ExtractObservationsInput = z.infer<typeof input>;
export type ExtractObservationsOutput = z.infer<typeof output>;

export const extractObservationsV1: AITask<ExtractObservationsInput, ExtractObservationsOutput> = {
  id: 'extract-observations',
  version: 1,
  tier: 'fast',
  description: 'Suggest observations grounded in evidence, each citing its evidence.',
  input,
  output,
  system: [
    'You help a UX researcher organise qualitative research.',
    'Suggest observations: things noticed in the evidence, not conclusions.',
    'Cite only the evidence ids you were given. Never invent quotes.',
    'Participants are pseudonyms; never guess who they are.',
  ].join('\n'),
  buildPrompt: (i) =>
    [
      i.studyGoal ? `Study goal: ${i.studyGoal}` : null,
      i.researchQuestions.length
        ? `Research questions:\n- ${i.researchQuestions.join('\n- ')}`
        : null,
      'Evidence:',
      ...i.evidence.map((e) => `[${e.id}] ${e.participant ?? 'Unattributed'}: ${e.text}`),
    ]
      .filter(Boolean)
      .join('\n\n'),
  evidenceIds: (i) => i.evidence.map((e) => e.id),
  citedEvidenceIds: (o) => o.observations.flatMap((obs) => obs.evidenceIds),
};
