import { z } from 'zod/v4';
import type { AITask } from '../types';

/**
 * Drafts an interview guide, usability test script or survey for a study
 * (roadmap Phase 9a). It reads only what the researcher wrote (the study's
 * goal and questions, the project brief), never participant evidence, so it
 * cites nothing. A person reviews and edits the draft before using it.
 */

export const GUIDE_METHODS = ['interview', 'survey', 'usability_test'] as const;

const input = z.object({
  method: z.enum(GUIDE_METHODS),
  studyTitle: z.string().min(1).max(200),
  goal: z.string().max(2000).nullable(),
  researchQuestions: z.array(z.string().min(1).max(400)).max(10),
  hypotheses: z.array(z.string().min(1).max(400)).max(20),
  participantGroups: z.array(z.string().min(1).max(200)).max(10),
  offLimits: z.array(z.string().min(1).max(200)).max(20),
  background: z.string().max(4000).nullable(),
  sessionMinutes: z.number().int().min(5).max(240),
});

const output = z.object({
  sections: z
    .array(
      z.object({
        title: z.string().min(1).max(120),
        minutes: z
          .number()
          .int()
          .min(0)
          .max(240)
          .describe('Minutes for this section; 0 for a survey.'),
        questions: z
          .array(
            z.object({
              text: z.string().min(1).max(600),
              kind: z.enum(['open', 'scale', 'choice', 'task']),
              probes: z
                .array(z.string().max(300))
                .max(6)
                .describe('Follow-ups if the answer is thin; empty for a survey.'),
              options: z
                .array(z.string().max(120))
                .max(12)
                .describe('Answers to pick from for scale and choice questions; otherwise empty.'),
              researchQuestion: z
                .number()
                .int()
                .min(1)
                .nullable()
                .describe(
                  'Which research question (1 = first) this helps answer; null for housekeeping.',
                ),
            }),
          )
          .min(1)
          .max(12),
      }),
    )
    .min(1)
    .max(12),
});

/** A usable guide has a few sections and enough questions to fill a session. */
export const MIN_GUIDE_SECTIONS = 3;
export const MIN_GUIDE_QUESTIONS = 6;

export type DraftStudyGuideInput = z.infer<typeof input>;
export type DraftStudyGuideOutput = z.infer<typeof output>;

const FORM: Record<(typeof GUIDE_METHODS)[number], string> = {
  interview:
    'A semi-structured interview guide: welcome and consent, a warm-up, one section per research question with open questions and probes, a short section checking the hypotheses, and a wrap-up.',
  usability_test:
    'A usability test script: welcome and think-aloud, background, one task per research question (a scenario that gives the goal but never names buttons or labels) with a rating question after each, and a wrap-up.',
  survey:
    'A survey: an optional screener, then scale or choice questions with a few open ones per research question, hypotheses as agreement statements, and a closing question. No probes.',
};

export const draftStudyGuideV1: AITask<DraftStudyGuideInput, DraftStudyGuideOutput> = {
  id: 'draft-study-guide',
  version: 1,
  tier: 'balanced',
  maxOutputTokens: 4000,
  description: 'Draft an interview guide, test script or survey from a study and its brief.',
  input,
  output,
  system: [
    'You help a UX researcher plan a study. Write questions in plain, neutral words.',
    'Ask about real past behaviour ("tell me about the last time"), not opinions about the future.',
    'Never lead: do not hint at the answer you expect, and ask one thing per question.',
    'Never ask about a topic listed as off limits. Do not invent facts about the product.',
    'Keep the whole session within the minutes given.',
  ].join('\n'),
  buildPrompt: (i) =>
    [
      `Write: ${FORM[i.method]}`,
      `Study: ${i.studyTitle}${i.goal ? `. Goal: ${i.goal}` : ''}`,
      i.researchQuestions.length
        ? `Research questions:\n${i.researchQuestions.map((q, n) => `${n + 1}. ${q}`).join('\n')}`
        : 'No research questions yet: base it on the goal.',
      i.hypotheses.length ? `Hypotheses to check:\n- ${i.hypotheses.join('\n- ')}` : null,
      i.participantGroups.length ? `Who we talk to: ${i.participantGroups.join('; ')}` : null,
      i.background ? `Background: ${i.background}` : null,
      i.offLimits.length ? `Off limits, never ask about: ${i.offLimits.join('; ')}` : null,
      `Length: ${i.sessionMinutes} minutes${i.method === 'survey' ? ' to complete' : ''}.`,
      `Cover every research question with its own section. Write at least ${MIN_GUIDE_SECTIONS} sections and ${Math.max(MIN_GUIDE_QUESTIONS, Math.min(30, Math.round(i.sessionMinutes / 3)))} questions in total.`,
    ]
      .filter(Boolean)
      .join('\n'),
  // A reply with one or two thin sections is "empty" for this task: the engine looks again.
  isEmpty: (o) =>
    o.sections.length < MIN_GUIDE_SECTIONS ||
    o.sections.reduce((n, s) => n + s.questions.length, 0) < MIN_GUIDE_QUESTIONS,
  evidenceIds: () => [],
  citedEvidenceIds: () => [],
};
