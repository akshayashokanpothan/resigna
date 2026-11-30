import { z } from 'zod/v4';
import type { AITask } from '../types';
import { ref, resolveRef } from './refs';

/**
 * Suggests themes: groups of accepted observations that share a pattern
 * (roadmap Phase 4b). Each theme names the observations it groups (O1, O2…)
 * and says why. When the board already has themes, new observations are first
 * suggested into the theme they fit (T1, T2…); only the rest form new themes.
 * A person accepts, renames, reshapes or dismisses each suggestion.
 */

const input = z.object({
  studyGoal: z.string().nullable(),
  researchQuestions: z.array(z.string()),
  /** Theme names that already exist, so they aren't suggested again. */
  existingThemes: z.array(z.string()).max(200),
  /** Accepted themes new observations can join, with what's in them (refs T1, T2…). */
  themes: z
    .array(
      z.object({
        id: z.string().uuid(),
        name: z.string().min(1),
        observations: z.array(z.object({ text: z.string().min(1), tags: z.array(z.string()) })),
      }),
    )
    .max(200)
    // Runs from before 30 Nov 2026 had no themes to join.
    .default([]),
  observations: z
    .array(
      z.object({
        id: z.string().uuid(),
        kind: z.string().nullable(),
        text: z.string().min(1),
        tags: z.array(z.string()),
        participants: z.array(z.string()),
        /** The evidence the observation rests on: every piece must pass the consent filter. */
        evidence: z.array(z.object({ id: z.string().uuid(), text: z.string().min(1) })).min(1),
      }),
    )
    .min(1)
    .max(300),
});

const output = z.object({
  themes: z
    .array(
      z.object({
        name: z
          .string()
          .min(1)
          .max(120)
          .describe('A short name for the pattern, two to six words, in sentence case.'),
        why: z.string().min(1).max(400),
        observations: z
          .array(z.string())
          .min(2)
          .describe('Refs of the observations this theme groups, e.g. ["O1", "O4"].'),
      }),
    )
    .max(20),
  additions: z
    .array(
      z.object({
        observation: z.string().describe('Ref of a new observation, e.g. "O3".'),
        theme: z.string().describe('Ref of the existing theme it fits, e.g. "T2".'),
        why: z.string().min(1).max(400),
      }),
    )
    .max(300)
    .default([]),
});

export type SuggestThemesInput = z.infer<typeof input>;
export type SuggestThemesOutput = z.infer<typeof output>;

/** The observation ids a theme groups, ignoring refs the input didn't have. */
export function themeObservationIds(
  t: SuggestThemesOutput['themes'][number],
  i: SuggestThemesInput,
): string[] {
  return [
    ...new Set(
      t.observations
        .map((r) => resolveRef('O', i.observations, r))
        .filter((id): id is string => !!id),
    ),
  ];
}

/** An addition's observation and theme ids, or null when a ref isn't one the input had. */
export function additionIds(
  a: SuggestThemesOutput['additions'][number],
  i: SuggestThemesInput,
): { observationId: string; themeId: string } | null {
  const observationId = resolveRef('O', i.observations, a.observation);
  const themeId = resolveRef('T', i.themes, a.theme);
  return observationId && themeId ? { observationId, themeId } : null;
}

export const suggestThemesV1: AITask<SuggestThemesInput, SuggestThemesOutput> = {
  id: 'suggest-themes',
  version: 1,
  tier: 'fast',
  maxOutputTokens: 8000,
  description: 'Group observations into themes, each citing the observations it groups.',
  input,
  output,
  system: [
    'You help a UX researcher build an affinity map from their observations.',
    'Group the observations (O1, O2…) into themes: recurring patterns that several',
    'observations share. A theme needs at least two observations. Name each theme in a',
    'few plain words that describe the pattern, not a conclusion or a recommendation.',
    'Say why the observations belong together. Cite only refs you were given. An',
    'observation goes in at most one theme; leave out observations that fit nowhere.',
    'Do not repeat existing themes. Participants are pseudonyms; never guess who they are.',
    'When existing themes (T1, T2…) are listed, first add each new observation that clearly',
    'fits one of them to "additions", saying why; group only the rest into new themes.',
  ].join('\n'),
  buildPrompt: (i) =>
    [
      i.studyGoal ? `Study goal: ${i.studyGoal}` : null,
      i.researchQuestions.length
        ? `Research questions:\n- ${i.researchQuestions.join('\n- ')}`
        : null,
      i.themes.length
        ? `Existing themes new observations can join:\n${i.themes
            .map((t, n) =>
              [
                `[${ref('T', n)}] ${t.name}`,
                ...t.observations.slice(0, 5).map((o) => `  has: ${o.text}`),
              ].join('\n'),
            )
            .join('\n')}`
        : null,
      i.existingThemes.length ? `Existing themes:\n- ${i.existingThemes.join('\n- ')}` : null,
      i.themes.length ? 'New observations:' : 'Observations:',
      i.observations
        .map((o, n) =>
          [
            `[${ref('O', n)}] ${o.text}`,
            o.kind ? `  kind: ${o.kind}` : null,
            o.tags.length ? `  tags: ${o.tags.join(', ')}` : null,
            o.participants.length ? `  from: ${o.participants.join(', ')}` : null,
            ...o.evidence.slice(0, 5).map((e) => `  quote: “${e.text}”`),
          ]
            .filter(Boolean)
            .join('\n'),
        )
        .join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n'),
  evidenceIds: (i) => [...new Set(i.observations.flatMap((o) => o.evidence.map((e) => e.id)))],
  // Themes cite observations, not evidence; every observation's evidence was checked on the way in.
  citedEvidenceIds: () => [],
};
