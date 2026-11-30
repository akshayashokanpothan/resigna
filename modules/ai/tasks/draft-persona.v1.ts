import { z } from 'zod/v4';
import type { AITask } from '../types';
import { ref, resolveRef } from './refs';

/**
 * Drafts a persona from a project's accepted insights (roadmap Phase 6b).
 * Every line of the draft cites the insights it comes from, and may cite the
 * quotes behind them; the quotes section cites quotes only. Participants are
 * sent by code with their attributes, never by name. Nothing is saved until a
 * person reviews the draft and saves it.
 */

const input = z.object({
  /** Participants the insights rest on: codes and attributes only. */
  participants: z
    .array(z.object({ label: z.string(), attributes: z.record(z.string(), z.string()) }))
    .max(200),
  insights: z
    .array(
      z.object({
        id: z.string().uuid(),
        statement: z.string().min(1),
        themes: z.array(z.string()),
        /** Ids of accepted quotes that support it (each one is in `evidence`). */
        evidenceIds: z.array(z.string().uuid()),
      }),
    )
    .min(1)
    .max(60),
  /** Accepted, consent-filtered quotes behind the insights. */
  evidence: z
    .array(
      z.object({
        id: z.string().uuid(),
        participant: z.string().nullable(),
        text: z.string().min(1),
      }),
    )
    .max(300),
});

const line = z.object({
  text: z.string().min(1).max(300).describe('One short line, in plain words, about this person.'),
  insights: z.array(z.string()).min(1).describe('Refs of the insights it comes from, e.g. ["I1"].'),
  quotes: z.array(z.string()).describe('Refs of quotes that show it, e.g. ["E3"]; may be empty.'),
});

const output = z.object({
  name: z.string().min(1).max(80).describe('A short descriptive name, not a made-up first name.'),
  summary: z.string().min(1).max(400),
  basedOn: z
    .string()
    .max(300)
    .describe('Who it rests on: participant codes and shared attributes.'),
  goals: z.array(line).max(8),
  needs: z.array(line).max(8),
  painPoints: z.array(line).max(8),
  behaviours: z.array(line).max(8),
  quotes: z.array(z.object({ quote: z.string().describe('Ref of the quote, e.g. "E2".') })).max(5),
});

export type DraftPersonaInput = z.infer<typeof input>;
export type DraftPersonaOutput = z.infer<typeof output>;
export type DraftPersonaLine = z.infer<typeof line>;

export const personaInsightIds = (l: DraftPersonaLine, i: DraftPersonaInput) => [
  ...new Set(
    l.insights.map((r) => resolveRef('I', i.insights, r)).filter((id): id is string => !!id),
  ),
];

export const personaQuoteIds = (refs: string[], i: DraftPersonaInput) => [
  ...new Set(refs.map((r) => resolveRef('E', i.evidence, r)).filter((id): id is string => !!id)),
];

const LINE_SECTIONS = ['goals', 'needs', 'painPoints', 'behaviours'] as const;

export const draftPersonaV1: AITask<DraftPersonaInput, DraftPersonaOutput> = {
  id: 'draft-persona',
  version: 1,
  tier: 'deep',
  maxOutputTokens: 4000,
  description: 'Draft a persona from accepted insights, citing them line by line.',
  input,
  output,
  system: [
    'You help a UX researcher draft a persona from their accepted insights.',
    'Write short lines for goals, needs, pain points and behaviours. Each line must',
    'come from the insights (I1, I2…) it cites; do not add anything the insights',
    'do not say. A line may also cite quotes (E1, E2…) that show it. Pick up to',
    'five quotes that bring the persona to life. Name the persona by what sets it',
    'apart (for example "The busy freelancer"), never with a made-up personal',
    'name. Refer to participants by code only. Cite only refs you were given.',
  ].join('\n'),
  buildPrompt: (i) =>
    [
      i.participants.length
        ? `Participants:\n${i.participants
            .map(
              (p) =>
                `- ${p.label}${
                  Object.keys(p.attributes).length
                    ? ` (${Object.entries(p.attributes)
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(', ')})`
                    : ''
                }`,
            )
            .join('\n')}`
        : null,
      'Insights:',
      i.insights
        .map(
          (s, n) =>
            `[${ref('I', n)}] ${s.statement}${s.themes.length ? ` (themes: ${s.themes.join(', ')})` : ''}`,
        )
        .join('\n'),
      i.evidence.length
        ? `Quotes:\n${i.evidence
            .map(
              (e, n) => `[${ref('E', n)}]${e.participant ? ` ${e.participant}:` : ''} “${e.text}”`,
            )
            .join('\n')}`
        : null,
    ]
      .filter(Boolean)
      .join('\n\n'),
  evidenceIds: (i) => i.evidence.map((e) => e.id),
  citedEvidenceIds: (o, i) => [
    ...LINE_SECTIONS.flatMap((s) => o[s].flatMap((l) => personaQuoteIds(l.quotes, i))),
    ...personaQuoteIds(
      o.quotes.map((q) => q.quote),
      i,
    ),
  ],
};
