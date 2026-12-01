import { z } from 'zod/v4';
import type { AITask } from '../types';
import { ref, resolveRef } from './refs';

/**
 * Drafts a journey map, report, summary or opportunity map from a project's
 * accepted insights and opportunities (roadmap Phase 6c). Every line cites
 * the insights (I1…) or opportunities (O1…) it comes from, and may cite
 * quotes (E1…); context lines (a report's background and method) cite
 * nothing. Nothing is saved until a person reviews the draft and saves it.
 */

export const DRAFT_ARTIFACT_TYPES = [
  'journey_map',
  'report',
  'summary',
  'opportunity_map',
] as const;
export type DraftArtifactType = (typeof DRAFT_ARTIFACT_TYPES)[number];

/** The sections each template has, as the model may name them. */
export const DRAFT_SECTIONS: Record<DraftArtifactType, readonly string[]> = {
  journey_map: ['doing', 'thinking', 'painPoints', 'opportunities'],
  report: ['background', 'method', 'findings', 'recommendations', 'quotes'],
  summary: ['findings', 'nextSteps', 'quotes'],
  opportunity_map: ['now', 'next', 'later', 'unprioritised'],
};

/** Sections whose lines need no citation (context). */
export const CONTEXT_SECTIONS = new Set(['background', 'method']);

const input = z.object({
  type: z.enum(DRAFT_ARTIFACT_TYPES),
  projectName: z.string(),
  /** Goals of the project's studies, for a report's background. */
  studyGoals: z.array(z.string()).max(20),
  /** Methods used across studies (interviews, surveys…), for a report's method. */
  methods: z.array(z.string()).max(20),
  sources: z.number().int().min(0),
  participants: z.number().int().min(0),
  insights: z
    .array(
      z.object({
        id: z.string().uuid(),
        statement: z.string().min(1),
        themes: z.array(z.string()),
        evidenceIds: z.array(z.string().uuid()),
      }),
    )
    .max(60),
  opportunities: z
    .array(
      z.object({
        id: z.string().uuid(),
        title: z.string().min(1),
        priority: z.enum(['now', 'next', 'later']).nullable(),
        insightIds: z.array(z.string().uuid()),
      }),
    )
    .max(60),
  evidence: z
    .array(
      z.object({ id: z.string().uuid(), participant: z.string().nullable(), text: z.string() }),
    )
    .max(300),
});

const output = z.object({
  name: z.string().min(1).max(120),
  summary: z.string().max(600),
  /** Journey map: stage names in order (3 to 6). Opportunity map: theme names. */
  stages: z.array(z.string().min(1).max(60)).max(8),
  lines: z
    .array(
      z.object({
        section: z.string().describe('One of the section ids you were given.'),
        text: z.string().max(400),
        insights: z.array(z.string()).describe('Refs of insights, e.g. ["I1"].'),
        opportunities: z.array(z.string()).describe('Refs of opportunities, e.g. ["O2"].'),
        quotes: z.array(z.string()).describe('Refs of quotes, e.g. ["E3"]; may be empty.'),
        stage: z
          .number()
          .int()
          .min(1)
          .nullable()
          .describe(
            'Journey map or opportunity map: the stage (theme) number, 1 = first; null otherwise.',
          ),
      }),
    )
    .max(80),
});

export type DraftArtifactInput = z.infer<typeof input>;
export type DraftArtifactOutput = z.infer<typeof output>;
export type DraftArtifactLine = DraftArtifactOutput['lines'][number];

const ids = (prefix: string, items: readonly { id: string }[], refs: string[]) => [
  ...new Set(refs.map((r) => resolveRef(prefix, items, r)).filter((id): id is string => !!id)),
];

export const lineInsightIds = (l: DraftArtifactLine, i: DraftArtifactInput) =>
  ids('I', i.insights, l.insights);
export const lineOpportunityIds = (l: DraftArtifactLine, i: DraftArtifactInput) =>
  ids('O', i.opportunities, l.opportunities);
export const lineQuoteIds = (l: DraftArtifactLine, i: DraftArtifactInput) =>
  ids('E', i.evidence, l.quotes);

const GUIDE: Record<DraftArtifactType, string> = {
  journey_map:
    'A journey map. Name 3 to 6 stages in order. Put each line in a lane (doing, thinking, painPoints, opportunities) and a stage. Lines in the opportunities lane cite opportunities.',
  report:
    'A research report. background and method are context lines that cite nothing. Each finding cites its insights; each recommendation cites an opportunity. Pick up to five quotes.',
  summary:
    'A one-page summary: up to five key findings (citing insights), up to five next steps (citing opportunities), and up to three quotes.',
  opportunity_map:
    'An opportunity map: themes across (name them as stages, up to 8), priorities down. One line per opportunity, in the section for its priority (now, next, later, unprioritised) and the stage of its theme, citing the opportunity and its insights.',
};

export const draftArtifactV1: AITask<DraftArtifactInput, DraftArtifactOutput> = {
  id: 'draft-artifact',
  version: 1,
  tier: 'deep',
  maxOutputTokens: 6000,
  description: 'Draft a journey map, report, summary or opportunity map, citing every line.',
  input,
  output,
  system: [
    'You help a UX researcher turn their accepted insights and opportunities into a design artifact.',
    'Write short lines in plain words. Each line must come from the insights (I1…) or',
    'opportunities (O1…) it cites; add nothing they do not say. A line may also cite',
    'quotes (E1…). A quotes section has one line per quote, citing it. Refer to',
    'participants by code only. Cite only refs you were given.',
  ].join('\n'),
  buildPrompt: (i) =>
    [
      `Artifact: ${GUIDE[i.type]}`,
      `Sections: ${DRAFT_SECTIONS[i.type].join(', ')}`,
      `Project: ${i.projectName}. ${i.sources} sources, ${i.participants} participants.`,
      i.studyGoals.length ? `Study goals:\n- ${i.studyGoals.join('\n- ')}` : null,
      i.methods.length ? `Methods: ${i.methods.join(', ')}` : null,
      i.insights.length
        ? `Insights:\n${i.insights
            .map(
              (s, n) =>
                `[${ref('I', n)}] ${s.statement}${s.themes.length ? ` (themes: ${s.themes.join(', ')})` : ''}`,
            )
            .join('\n')}`
        : null,
      i.opportunities.length
        ? `Opportunities:\n${i.opportunities
            .map(
              (o, n) =>
                `[${ref('O', n)}] ${o.title}${o.priority ? ` (priority: ${o.priority})` : ''}`,
            )
            .join('\n')}`
        : null,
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
  citedEvidenceIds: (o, i) => o.lines.flatMap((l) => lineQuoteIds(l, i)),
};
