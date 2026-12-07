import { z } from 'zod';
import { BRIEF_METHODS, GOAL_TYPES } from '../types/brief.types';

export const BRIEF_LIMITS = {
  questions: 10,
  question: 300,
  groups: 10,
  hypotheses: 20,
  hypothesis: 400,
  offLimits: 20,
  decision: 1000,
  goal: 2000,
  background: 4000,
} as const;

export const briefDraftSchema = z.object({
  researchQuestions: z
    .array(z.string().trim().min(1).max(BRIEF_LIMITS.question))
    .max(BRIEF_LIMITS.questions),
  decision: z.string().trim().max(BRIEF_LIMITS.decision),
  decisionOwner: z.string().trim().max(200),
  goalType: z.enum(GOAL_TYPES).nullable(),
  goal: z.string().trim().max(BRIEF_LIMITS.goal),
  methods: z.array(z.enum(BRIEF_METHODS)),
  participantGroups: z.array(z.string().trim().min(1).max(120)).max(BRIEF_LIMITS.groups),
  timing: z.string().trim().max(200),
  hypotheses: z
    .array(
      z.object({
        id: z.string().min(1),
        text: z.string().trim().min(1).max(BRIEF_LIMITS.hypothesis),
      }),
    )
    .max(BRIEF_LIMITS.hypotheses),
  offLimits: z.array(z.string().trim().min(1).max(120)).max(BRIEF_LIMITS.offLimits),
  background: z.string().trim().max(BRIEF_LIMITS.background),
});
