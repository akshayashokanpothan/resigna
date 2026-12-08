import { z } from 'zod/v4';
import type { AITask } from '../types';
import { isMeaningful, MEANINGFUL_MESSAGE } from './meaningful';
import { ref, resolveRef } from './refs';

/**
 * Reads one source and suggests (1) evidence: the exact words worth keeping as
 * quotes, and (2) personal data that should be confirmed and masked.
 * Segments are shown to the model as S1, S2…; it cites those refs, and the
 * server finds each quote's exact position in the segment before saving.
 * Nothing is saved as research until a person accepts it.
 */

const input = z.object({
  studyGoal: z.string().nullable(),
  researchQuestions: z.array(z.string()),
  sourceType: z.string(),
  segments: z
    .array(
      z.object({
        id: z.string().uuid(),
        speaker: z.string().nullable(),
        isResearcher: z.boolean(),
        participant: z.string().nullable(),
        text: z.string().min(1),
      }),
    )
    .min(1)
    .max(600),
});

const PII_CATEGORIES = [
  'name',
  'email',
  'phone',
  'address',
  'organisation',
  'id_number',
  'health',
  'other',
] as const;

const output = z.object({
  quotes: z
    .array(
      z.object({
        segment: z.string().describe('The ref of the segment the quote is from, e.g. "S4".'),
        quote: z
          .string()
          .min(1)
          .max(2000)
          .describe('Copied character for character from that segment, without the speaker label.'),
        why: z
          .string()
          .min(1)
          .max(400)
          .refine(isMeaningful, MEANINGFUL_MESSAGE)
          .describe('One sentence: why this matters for the study goal or questions.'),
      }),
    )
    .max(40),
  personalData: z
    .array(
      z.object({
        segment: z.string(),
        text: z.string().min(1).max(200).describe('Copied exactly from that segment.'),
        category: z.enum(PII_CATEGORIES),
        why: z.string().min(1).max(200),
      }),
    )
    .max(60),
});

export type AnalyzeSourceInput = z.infer<typeof input>;
export type AnalyzeSourceOutput = z.infer<typeof output>;

/** The segment id a ref points at, or null for a ref the input didn't have (the item is dropped). */
export const segmentIdOf = (inputValue: AnalyzeSourceInput, value: string) =>
  resolveRef('S', inputValue.segments, value);

export const analyzeSourceV1: AITask<AnalyzeSourceInput, AnalyzeSourceOutput> = {
  id: 'analyze-source',
  version: 1,
  tier: 'fast',
  maxOutputTokens: 16000,
  description: 'Suggest evidence quotes and flag personal data in one source.',
  input,
  output,
  isEmpty: (o) => o.quotes.length === 0,
  system: [
    'You help a UX researcher organise qualitative research. You read one research source,',
    'split into numbered segments (S1, S2…), and return two lists.',
    '',
    'quotes: the passages a researcher would save as evidence. Pick what participants said',
    'or did that bears on the study goal and research questions: behaviours, pain points,',
    'needs, goals, workarounds, expectations, strong feelings. Prefer one complete thought',
    'per quote, usually one to three sentences. Copy each quote character for character from',
    'a single segment, leaving out the speaker label at its start. Never paraphrase, join',
    'segments, fix typos or add ellipses. Never quote segments marked RESEARCHER. Skip',
    'small talk. Fewer, stronger quotes beat many weak ones.',
    '',
    'personalData: words that identify a real person or organisation, or reveal sensitive',
    "health details: real names, emails, phone numbers, street addresses, employers'",
    'names, account or ID numbers. Participant labels such as P04 or Speaker 2 are',
    'pseudonyms, not personal data. Copy each item exactly as it appears. Text shown as',
    '[personal data] is already masked.',
    '',
    'For each item give a one-sentence "why" in plain words. Participants are pseudonyms;',
    'never guess who they are. Return empty lists when nothing fits.',
    '',
    'Example. Segments: [S1] (RESEARCHER) How do you send invoices? [S2] (P01) Honestly I copy',
    "last month's invoice into a spreadsheet and change the dates by hand. My email is",
    'sam@example.com. Reply:',
    '{"quotes":[{"segment":"S2","quote":"I copy last month\'s invoice into a spreadsheet and change the dates by hand.","why":"A manual workaround for invoicing."}],',
    '"personalData":[{"segment":"S2","text":"sam@example.com","category":"email","why":"An email address."}]}',
    'The quote is copied exactly, without "Honestly", S1 is skipped because it is the researcher.',
    'Reply with the JSON object only.',
  ].join('\n'),
  buildPrompt: (i) =>
    [
      i.studyGoal ? `Study goal: ${i.studyGoal}` : 'Study goal: not set',
      i.researchQuestions.length
        ? `Research questions:\n- ${i.researchQuestions.join('\n- ')}`
        : null,
      `Source type: ${i.sourceType.replaceAll('_', ' ')}`,
      'Segments:',
      i.segments
        .map((s, n) => {
          const who = s.isResearcher
            ? 'RESEARCHER'
            : (s.participant ?? s.speaker ?? 'Unattributed');
          return `[${ref('S', n)}] (${who}) ${s.text}`;
        })
        .join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n'),
  evidenceIds: () => [],
  citedEvidenceIds: () => [],
  segmentIds: (i) => i.segments.map((s) => s.id),
  // Refs resolve only to segments that were sent; an unknown ref cites nothing and is dropped.
  citedSegmentIds: (o, i) =>
    [...o.quotes.map((q) => q.segment), ...o.personalData.map((p) => p.segment)]
      .map((ref) => segmentIdOf(i, ref))
      .filter((id): id is string => !!id),
};
