import type { BriefDraft, BriefMethod, GoalType } from '../types/brief.types';

export const BRIEF_STEPS = [
  { id: 'questions', title: 'What do you want to understand?' },
  { id: 'decision', title: 'What decision will this inform?' },
  { id: 'goal', title: 'What is the main goal?' },
  { id: 'process', title: 'How are you planning to research it?' },
  { id: 'assumptions', title: 'What do you already believe?' },
  { id: 'context', title: 'Anything off limits or worth knowing?' },
] as const;
export type BriefStepId = (typeof BRIEF_STEPS)[number]['id'];

export const GOAL_LABELS: Record<GoalType, { label: string; hint: string }> = {
  explore: {
    label: 'Explore a new problem',
    hint: 'We are not sure what the real problem is yet.',
  },
  validate: { label: 'Validate a concept', hint: 'We have an idea and want to test if it holds.' },
  usability: { label: 'Evaluate usability', hint: 'We want to see where people struggle.' },
  satisfaction: { label: 'Measure satisfaction', hint: 'We want to know how it is going today.' },
  segment: { label: 'Understand a segment', hint: 'We want to know a group of people better.' },
  other: { label: 'Something else', hint: 'Describe it in your own words.' },
};

export const METHOD_LABELS: Record<BriefMethod, string> = {
  interviews: 'Interviews',
  survey: 'Survey',
  usability_test: 'Usability test',
  field_study: 'Field study',
  diary_study: 'Diary study',
  analytics: 'Analytics',
};

/** Methods worth pre-selecting when a goal is chosen and none are ticked yet. */
export const SUGGESTED_METHODS: Record<GoalType, BriefMethod[]> = {
  explore: ['interviews', 'field_study'],
  validate: ['interviews', 'survey'],
  usability: ['usability_test'],
  satisfaction: ['survey', 'analytics'],
  segment: ['interviews', 'survey'],
  other: [],
};

export const EXAMPLES = {
  questions: [
    'Why do shoppers abandon checkout?',
    'How do new users decide whether to trust us?',
    'What do teams do when a handoff breaks?',
  ],
  decision: [
    'Whether to rebuild onboarding next quarter',
    'Which of two concepts to take to design',
    'Where to focus the next release',
  ],
  assumptions: [
    'People leave because shipping costs surprise them',
    'Managers care more about speed than accuracy',
  ],
} as const;

export function emptyBrief(): BriefDraft {
  return {
    researchQuestions: [],
    decision: '',
    decisionOwner: '',
    goalType: null,
    goal: '',
    methods: [],
    participantGroups: [],
    timing: '',
    hypotheses: [],
    offLimits: [],
    background: '',
  };
}

/** Which steps have something in them. Empty steps are the ones the info bar nags about. */
export function stepFilled(step: BriefStepId, b: BriefDraft): boolean {
  switch (step) {
    case 'questions':
      return b.researchQuestions.length > 0;
    case 'decision':
      return b.decision.trim() !== '';
    case 'goal':
      return b.goalType !== null || b.goal.trim() !== '';
    case 'process':
      return b.methods.length > 0 || b.participantGroups.length > 0 || b.timing.trim() !== '';
    case 'assumptions':
      return b.hypotheses.length > 0;
    case 'context':
      return b.offLimits.length > 0 || b.background.trim() !== '';
  }
}

export function filledSteps(b: BriefDraft): BriefStepId[] {
  return BRIEF_STEPS.filter((s) => stepFilled(s.id, b)).map((s) => s.id);
}

export function missingSteps(b: BriefDraft): BriefStepId[] {
  // "context" is optional by design, so it never counts as missing.
  return BRIEF_STEPS.filter((s) => s.id !== 'context' && !stepFilled(s.id, b)).map((s) => s.id);
}

export function isBriefEmpty(b: BriefDraft): boolean {
  return filledSteps(b).length === 0;
}

/** One line per non-empty list entry, trimmed, de-duplicated, capped. */
export function cleanList(values: string[], max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const t = v.trim();
    const key = t.toLowerCase();
    if (!t || seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

export function splitLines(text: string): string[] {
  return text.split('\n');
}

/** Turns edited lines back into hypotheses, keeping the id of a line whose text is unchanged. */
export function toHypotheses(
  lines: string[],
  previous: { id: string; text: string }[],
): { id: string; text: string }[] {
  const byText = new Map(previous.map((h) => [h.text.trim().toLowerCase(), h.id]));
  const used = new Set<string>();
  const out: { id: string; text: string }[] = [];
  let next = previous.reduce((m, h) => Math.max(m, Number(h.id.replace(/\D/g, '')) || 0), 0) + 1;
  for (const raw of cleanList(lines, 20)) {
    let id = byText.get(raw.toLowerCase());
    if (!id || used.has(id)) id = `h${next++}`;
    used.add(id);
    out.push({ id, text: raw });
  }
  return out;
}
