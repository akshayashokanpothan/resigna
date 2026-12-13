import type {
  Guide,
  GuideQuestion,
  GuideSection,
  PlanMethod,
  QuestionKind,
} from '../types/planner.types';

/** What a guide is built from: the study and the project brief, never participant evidence. */
export interface GuideInput {
  method: PlanMethod;
  studyTitle: string;
  goal: string | null;
  researchQuestions: string[];
  hypotheses: string[];
  participantGroups: string[];
  /** Topics the guide must not touch. */
  offLimits: string[];
  background: string | null;
  /** Interview or test length, or a survey's target completion time. */
  sessionMinutes: number;
}

export const SCALE_AGREE = [
  'Strongly disagree',
  'Disagree',
  'Neither agree nor disagree',
  'Agree',
  'Strongly agree',
];
export const SCALE_FREQUENCY = ['Never', 'Rarely', 'Sometimes', 'Often', 'Always'];
export const SCALE_EASE = ['Very difficult', 'Difficult', 'Neutral', 'Easy', 'Very easy'];

const MAX_SECTIONS = 20;
const MAX_QUESTIONS = 40;

export const emptyGuide = (): Guide => ({ sections: [] });

/** A short random id for a section or question made in the editor. */
export const newId = () => Math.random().toString(36).slice(2, 10);

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function q(
  id: string,
  text: string,
  extra: Partial<Omit<GuideQuestion, 'id' | 'text'>> = {},
): GuideQuestion {
  return {
    id,
    text,
    kind: extra.kind ?? 'open',
    probes: extra.probes ?? [],
    options: extra.options ?? [],
    forQuestion: extra.forQuestion ?? null,
  };
}

/** What kind of question a research question is, by its first words. */
function leadWord(question: string): 'why' | 'how' | 'what' | 'other' {
  const w = clean(question)
    .toLowerCase()
    .replace(/^[^a-z]+/, '');
  if (/^(why|what makes|what causes|what leads)/.test(w)) return 'why';
  if (/^(how|in what way)/.test(w)) return 'how';
  if (/^(what|which|who|where|when)/.test(w)) return 'what';
  return 'other';
}

const OPENER: Record<ReturnType<typeof leadWord>, string> = {
  why: 'What do you think usually leads to this?',
  how: 'How do you usually deal with this today?',
  what: 'What does this look like for you, day to day?',
  other: 'What comes to mind when you think about this?',
};

const GENERIC_PROBES = [
  'Can you give me an example?',
  'What did you mean by that?',
  'How did that feel?',
];

/** Minutes for a section, spread so the sections add up to the session length. */
function spreadMinutes(sections: GuideSection[], total: number) {
  const fixed = sections.filter((s) => s.minutes > 0 && s.id.startsWith('fixed'));
  const flexible = sections.filter((s) => !s.id.startsWith('fixed'));
  const left = Math.max(total - fixed.reduce((n, s) => n + s.minutes, 0), flexible.length * 3);
  const each = Math.max(3, Math.floor(left / Math.max(flexible.length, 1)));
  for (const s of flexible) s.minutes = each;
}

function interviewGuide(i: GuideInput): Guide {
  const sections: GuideSection[] = [];
  let n = 0;
  const id = () => `q${++n}`;
  sections.push({
    id: 'fixed-intro',
    title: 'Welcome and consent',
    minutes: 5,
    questions: [
      q(
        id(),
        'Thank them. Explain what the session is for and that there are no right or wrong answers.',
      ),
      q(
        id(),
        'Ask: “Are you happy for me to record this, and for the notes to be used in our research?”',
      ),
      q(id(), 'Remind them they can skip any question or stop at any time.'),
    ],
  });
  const groupLine = i.participantGroups.length
    ? `Tell me a bit about yourself and your role (${i.participantGroups.join(', ')}).`
    : 'Tell me a bit about yourself and what a usual day looks like.';
  sections.push({
    id: 'fixed-warmup',
    title: 'Warm-up',
    minutes: 5,
    questions: [q(id(), groupLine, { probes: ['What does that involve week to week?'] })],
  });
  for (const [index, rq] of i.researchQuestions.slice(0, 6).entries()) {
    const text = clean(rq);
    sections.push({
      id: `core-${index + 1}`,
      title: text.length > 90 ? `${text.slice(0, 87)}…` : text,
      minutes: 0,
      questions: [
        q(id(), 'Tell me about the last time this came up for you. What happened?', {
          probes: GENERIC_PROBES,
          forQuestion: text,
        }),
        q(id(), 'What were you trying to get done?', { forQuestion: text }),
        q(id(), OPENER[leadWord(text)], { probes: GENERIC_PROBES, forQuestion: text }),
        q(id(), 'What, if anything, got in the way?', {
          probes: ['What did you do about it?'],
          forQuestion: text,
        }),
        q(id(), 'Looking back, what would have made that easier?', { forQuestion: text }),
      ],
    });
  }
  if (i.researchQuestions.length === 0) {
    sections.push({
      id: 'core-1',
      title: i.goal ? clean(i.goal).slice(0, 90) : i.studyTitle,
      minutes: 0,
      questions: [
        q(id(), 'Tell me about the last time you ran into this. What happened?', {
          probes: GENERIC_PROBES,
        }),
        q(id(), 'What were you trying to get done?'),
        q(id(), 'What, if anything, got in the way?'),
      ],
    });
  }
  const hypotheses = i.hypotheses.slice(0, 3).map(clean).filter(Boolean);
  if (hypotheses.length > 0) {
    sections.push({
      id: 'assumptions',
      title: 'Check what we assume',
      minutes: 0,
      questions: hypotheses.map((h) =>
        q(id(), `How does this compare with your own experience: “${h}”?`, {
          probes: ['Ask this late, so it does not steer what they said earlier.'],
        }),
      ),
    });
  }
  sections.push({
    id: 'fixed-wrap',
    title: 'Wrap-up',
    minutes: 5,
    questions: [
      q(id(), 'Is there anything I should have asked and did not?'),
      q(id(), 'Who else would you suggest we talk to?'),
      q(id(), 'Thank them and say what happens next with what they shared.'),
    ],
  });
  spreadMinutes(sections, i.sessionMinutes);
  return { sections };
}

function usabilityGuide(i: GuideInput): Guide {
  const sections: GuideSection[] = [];
  let n = 0;
  const id = () => `q${++n}`;
  sections.push({
    id: 'fixed-intro',
    title: 'Welcome and consent',
    minutes: 5,
    questions: [
      q(id(), 'Explain you are testing the design, not the person, and there are no wrong moves.'),
      q(
        id(),
        'Ask them to think aloud as they go. Ask for consent to record the screen and voice.',
      ),
    ],
  });
  sections.push({
    id: 'fixed-background',
    title: 'Background',
    minutes: 5,
    questions: [
      q(id(), 'How do you usually do this today?', {
        probes: ['Which tools do you use?', 'What is the most annoying part?'],
      }),
    ],
  });
  const rqs = i.researchQuestions.slice(0, 6);
  for (const [index, rq] of (rqs.length ? rqs : [i.studyTitle]).entries()) {
    const text = clean(rq);
    sections.push({
      id: `core-${index + 1}`,
      title: `Task ${index + 1}`,
      minutes: 0,
      questions: [
        q(
          id(),
          `Scenario to write: a realistic situation where someone needs to find out “${text}”. Give the goal, not where to click.`,
          {
            kind: 'task',
            probes: [
              'What are you looking for now?',
              'What did you expect to happen?',
              'Is that what you expected?',
            ],
            forQuestion: rqs.length ? text : null,
          },
        ),
        q(id(), 'How easy or difficult was that task?', {
          kind: 'scale',
          options: SCALE_EASE,
          forQuestion: rqs.length ? text : null,
        }),
      ],
    });
  }
  sections.push({
    id: 'fixed-wrap',
    title: 'Wrap-up',
    minutes: 5,
    questions: [
      q(id(), 'Overall, how easy was this to use?', { kind: 'scale', options: SCALE_EASE }),
      q(id(), 'What was the most frustrating moment? What worked well?'),
      q(id(), 'Thank them and say what happens next.'),
    ],
  });
  spreadMinutes(sections, i.sessionMinutes);
  return { sections };
}

/** Survey length: scale and choice answers take about 20 seconds, open answers about a minute. */
export function surveyMinutes(sections: GuideSection[]): number {
  const seconds = sections
    .flatMap((s) => s.questions)
    .reduce((n, qu) => n + (qu.kind === 'open' ? 60 : 20), 0);
  return Math.max(1, Math.round(seconds / 60));
}

function surveyGuide(i: GuideInput): Guide {
  const sections: GuideSection[] = [];
  let n = 0;
  const id = () => `q${++n}`;
  if (i.participantGroups.length > 0) {
    sections.push({
      id: 'screener',
      title: 'Who you are',
      minutes: 0,
      questions: [
        q(id(), 'Which of these best describes you?', {
          kind: 'choice',
          options: [...i.participantGroups.slice(0, 10), 'None of these'],
        }),
      ],
    });
  }
  const rqs = i.researchQuestions.slice(0, 6);
  for (const [index, rq] of (rqs.length ? rqs : [i.studyTitle]).entries()) {
    const text = clean(rq);
    const forQuestion = rqs.length ? text : null;
    sections.push({
      id: `core-${index + 1}`,
      title: text.length > 90 ? `${text.slice(0, 87)}…` : text,
      minutes: 0,
      questions: [
        q(id(), 'How often does this come up for you?', {
          kind: 'scale',
          options: SCALE_FREQUENCY,
          forQuestion,
        }),
        q(id(), 'Tell us about the most recent time. What happened?', { forQuestion }),
      ],
    });
  }
  const hypotheses = i.hypotheses.slice(0, 5).map(clean).filter(Boolean);
  if (hypotheses.length > 0) {
    sections.push({
      id: 'assumptions',
      title: 'How much do you agree?',
      minutes: 0,
      questions: hypotheses.map((h) => q(id(), h, { kind: 'scale', options: SCALE_AGREE })),
    });
  }
  sections.push({
    id: 'closing',
    title: 'One last thing',
    minutes: 0,
    questions: [q(id(), 'Is there anything else you would like us to know?')],
  });
  for (const s of sections) s.minutes = Math.max(1, surveyMinutes([s]));
  return { sections };
}

/** Removes questions and probes that mention a topic marked off limits. Returns what was removed. */
export function applyOffLimits(
  guide: Guide,
  offLimits: string[],
): { guide: Guide; removed: number } {
  const terms = offLimits.map((t) => clean(t).toLowerCase()).filter((t) => t.length >= 3);
  if (terms.length === 0) return { guide, removed: 0 };
  let removed = 0;
  const hit = (text: string) => {
    const lower = text.toLowerCase();
    return terms.some((t) => lower.includes(t));
  };
  const sections = guide.sections
    .map((s) => ({
      ...s,
      questions: s.questions
        .filter((qu) => {
          const bad = hit(qu.text) || (qu.forQuestion ? hit(qu.forQuestion) : false);
          if (bad) removed++;
          return !bad;
        })
        .map((qu) => {
          const probes = qu.probes.filter((p) => {
            const bad = hit(p);
            if (bad) removed++;
            return !bad;
          });
          return { ...qu, probes };
        }),
    }))
    .filter((s) => s.questions.length > 0);
  return { guide: { sections }, removed };
}

/** The guide Resigna Basic writes: fixed structure, filled from the study and brief. No model, no cost. */
export function buildBasicGuide(input: GuideInput): { guide: Guide; removed: number } {
  const raw =
    input.method === 'survey'
      ? surveyGuide(input)
      : input.method === 'usability_test'
        ? usabilityGuide(input)
        : interviewGuide(input);
  return applyOffLimits(raw, input.offLimits);
}

/** Cleans a guide from any source (a model, the editor): trims, caps, drops empties, fixes ids. */
export function normalizeGuide(guide: Guide): Guide {
  const seen = new Set<string>();
  const unique = (id: string) => {
    let out = id || newId();
    while (seen.has(out)) out = newId();
    seen.add(out);
    return out;
  };
  const sections: GuideSection[] = [];
  let questions = 0;
  for (const s of guide.sections.slice(0, MAX_SECTIONS)) {
    const list: GuideQuestion[] = [];
    for (const qu of s.questions) {
      const text = clean(qu.text);
      if (!text || questions >= MAX_QUESTIONS * 2) continue;
      questions++;
      const kind: QuestionKind = qu.kind;
      list.push({
        id: unique(qu.id),
        text: text.slice(0, 600),
        kind,
        probes: qu.probes.map(clean).filter(Boolean).slice(0, 6),
        options:
          kind === 'scale' || kind === 'choice'
            ? qu.options.map(clean).filter(Boolean).slice(0, 12)
            : [],
        forQuestion: qu.forQuestion ? clean(qu.forQuestion).slice(0, 400) : null,
      });
    }
    if (list.length === 0) continue;
    sections.push({
      id: unique(s.id),
      title: clean(s.title).slice(0, 120) || 'Untitled section',
      minutes: Math.min(Math.max(Math.round(s.minutes) || 0, 0), 240),
      questions: list,
    });
  }
  return { sections };
}

export const guideMinutes = (g: Guide) => g.sections.reduce((n, s) => n + s.minutes, 0);
export const guideQuestionCount = (g: Guide) =>
  g.sections.reduce((n, s) => n + s.questions.length, 0);

/** Research questions no question in the guide helps answer. */
export function uncoveredQuestions(g: Guide, researchQuestions: string[]): string[] {
  const covered = new Set(g.sections.flatMap((s) => s.questions.map((qu) => qu.forQuestion)));
  return researchQuestions.map(clean).filter((r) => r && !covered.has(r));
}

/** The guide as Markdown, for pasting into a doc or printing. */
export function guideToMarkdown(title: string, method: PlanMethod, g: Guide): string {
  const kindLabel =
    method === 'survey'
      ? 'Survey'
      : method === 'usability_test'
        ? 'Test script'
        : 'Interview guide';
  const lines: string[] = [`# ${title}: ${kindLabel}`, ''];
  let n = 0;
  for (const s of g.sections) {
    lines.push(`## ${s.title}${method === 'survey' ? '' : ` (${s.minutes} min)`}`, '');
    for (const qu of s.questions) {
      n++;
      lines.push(`${n}. ${qu.text}`);
      if (qu.options.length) lines.push(`   - Options: ${qu.options.join(' · ')}`);
      for (const p of qu.probes) lines.push(`   - Probe: ${p}`);
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd() + '\n';
}
