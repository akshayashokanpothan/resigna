import { describe, expect, it } from 'vitest';
import {
  applyOffLimits,
  buildBasicGuide,
  guideMinutes,
  guideToMarkdown,
  normalizeGuide,
  surveyMinutes,
  uncoveredQuestions,
  type GuideInput,
} from './guide';
import { adviseSample, surveySample, targetSample } from './sample-size';
import { addBusinessDays, buildTimeline, nextBusinessDay } from './timeline';
import { draftStudyGuideV1 } from '@/modules/ai/tasks/draft-study-guide.v1';
import { draftStudyGuide } from '@/modules/ai/providers/rules/rules.provider';

const input = (over: Partial<GuideInput> = {}): GuideInput => ({
  method: 'interview',
  studyTitle: 'Checkout study',
  goal: 'Understand why shoppers leave',
  researchQuestions: ['Why do shoppers abandon checkout?', 'How do they compare prices?'],
  hypotheses: ['Shipping costs surprise people'],
  participantGroups: ['Shoppers who abandoned checkout'],
  offLimits: [],
  background: null,
  sessionMinutes: 45,
  ...over,
});

describe('sample size', () => {
  it('uses the standard survey formula', () => {
    expect(surveySample(10)).toBe(97);
    expect(surveySample(5)).toBe(385);
    expect(surveySample(7)).toBe(196);
  });

  it('clamps an absurd margin', () => {
    expect(surveySample(0)).toBe(surveySample(1));
    expect(surveySample(90)).toBe(surveySample(20));
  });

  it('recommends six interviews per group and scales with groups', () => {
    expect(adviseSample('interview', 0, 10).recommended).toBe(6);
    expect(adviseSample('interview', 3, 10).recommended).toBe(18);
    expect(adviseSample('interview', 3, 10).why).toContain('3 groups');
  });

  it('recommends five per group for usability tests', () => {
    const a = adviseSample('usability_test', 2, 10);
    expect(a.recommended).toBe(10);
    expect(a.min).toBe(10);
    expect(a.max).toBe(16);
  });

  it('works out invites for a survey', () => {
    const a = adviseSample('survey', 1, 10);
    expect(a.recommended).toBe(97);
    expect(a.invites).toBe(324);
  });

  it('prefers the person’s own target', () => {
    const a = adviseSample('interview', 1, 10);
    expect(targetSample(a, 9)).toBe(9);
    expect(targetSample(a, null)).toBe(6);
  });
});

describe('timeline', () => {
  it('moves weekends to Monday', () => {
    expect(nextBusinessDay('2026-12-12')).toBe('2026-12-14'); // Saturday
    expect(nextBusinessDay('2026-12-14')).toBe('2026-12-14');
  });

  it('adds business days across a weekend', () => {
    expect(addBusinessDays('2026-12-11', 1)).toBe('2026-12-14');
    expect(addBusinessDays('2026-12-14', 5)).toBe('2026-12-21');
  });

  it('plans interviews at the chosen pace', () => {
    const t = buildTimeline({
      method: 'interview',
      start: '2026-12-14',
      sample: 10,
      sessionsPerWeek: 5,
      recruitDays: 7,
      analysisDays: 5,
    });
    expect(t.fieldworkFrom).toBe('2026-12-21');
    expect(t.fieldworkDays).toBe(10);
    expect(t.fieldworkTo).toBe('2027-01-01');
    expect(t.analysisTo).toBe('2027-01-08');
    expect(t.long).toBe(false);
  });

  it('keeps a survey open a fixed ten working days', () => {
    const t = buildTimeline({
      method: 'survey',
      start: '2026-12-14',
      sample: 400,
      sessionsPerWeek: 1,
      recruitDays: 0,
      analysisDays: 0,
    });
    expect(t.fieldworkDays).toBe(10);
    expect(t.analysisTo).toBe(t.fieldworkTo);
  });

  it('flags very long fieldwork', () => {
    const t = buildTimeline({
      method: 'interview',
      start: '2026-12-14',
      sample: 60,
      sessionsPerWeek: 5,
      recruitDays: 0,
      analysisDays: 0,
    });
    expect(t.long).toBe(true);
  });
});

describe('Basic guide', () => {
  it('builds an interview guide with a section per research question', () => {
    const { guide } = buildBasicGuide(input());
    const titles = guide.sections.map((s) => s.title);
    expect(titles[0]).toBe('Welcome and consent');
    expect(titles).toContain('Why do shoppers abandon checkout?');
    expect(titles).toContain('How do they compare prices?');
    expect(titles).toContain('Check what we assume');
    expect(titles.at(-1)).toBe('Wrap-up');
  });

  it('fits the session length', () => {
    const { guide } = buildBasicGuide(input({ sessionMinutes: 60 }));
    expect(guideMinutes(guide)).toBeGreaterThanOrEqual(55);
    expect(guideMinutes(guide)).toBeLessThanOrEqual(65);
  });

  it('opens a "why" question with a cause question and tags the research question', () => {
    const { guide } = buildBasicGuide(input());
    const core = guide.sections.find((s) => s.title.startsWith('Why do shoppers'))!;
    expect(core.questions.some((q) => q.text.includes('leads to this'))).toBe(true);
    expect(core.questions.every((q) => q.forQuestion === 'Why do shoppers abandon checkout?')).toBe(
      true,
    );
  });

  it('asks about past behaviour, never a leading hypothesis', () => {
    const { guide } = buildBasicGuide(input());
    const all = guide.sections.flatMap((s) => s.questions.map((q) => q.text)).join('\n');
    expect(all).toContain('last time');
    const check = guide.sections.find((s) => s.id === 'assumptions')!;
    expect(check.questions[0]!.probes[0]).toContain('late');
  });

  it('falls back to the goal with no research questions', () => {
    const { guide } = buildBasicGuide(input({ researchQuestions: [], hypotheses: [] }));
    expect(guide.sections.some((s) => s.title.startsWith('Understand why shoppers'))).toBe(true);
  });

  it('builds a usability script with a task and a rating per research question', () => {
    const { guide } = buildBasicGuide(input({ method: 'usability_test', sessionMinutes: 30 }));
    const tasks = guide.sections.filter((s) => s.title.startsWith('Task'));
    expect(tasks).toHaveLength(2);
    expect(tasks[0]!.questions.map((q) => q.kind)).toEqual(['task', 'scale']);
    expect(tasks[0]!.questions[1]!.options).toHaveLength(5);
  });

  it('builds a survey with a screener, scales and agreement statements', () => {
    const { guide } = buildBasicGuide(
      input({
        method: 'survey',
        participantGroups: ['Buyers', 'Browsers'],
        hypotheses: ['Shipping costs surprise people'],
      }),
    );
    expect(guide.sections[0]!.questions[0]!.options).toEqual([
      'Buyers',
      'Browsers',
      'None of these',
    ]);
    const agree = guide.sections.find((s) => s.id === 'assumptions')!;
    expect(agree.questions[0]!.kind).toBe('scale');
    expect(agree.questions[0]!.options[0]).toBe('Strongly disagree');
    expect(surveyMinutes(guide.sections)).toBeGreaterThan(0);
    expect(guide.sections.every((s) => s.questions.every((q) => q.probes.length === 0))).toBe(true);
  });

  it('drops anything that touches an off-limits topic', () => {
    const { guide, removed } = buildBasicGuide(
      input({
        researchQuestions: ['Why do shoppers abandon checkout?', 'How do they feel about salary?'],
        hypotheses: ['Salary matters most'],
        offLimits: ['salary'],
      }),
    );
    const text = JSON.stringify(guide).toLowerCase();
    expect(text).not.toContain('salary');
    expect(removed).toBeGreaterThan(0);
  });

  it('finds research questions no question answers', () => {
    const { guide } = buildBasicGuide(input());
    expect(uncoveredQuestions(guide, ['Why do shoppers abandon checkout?'])).toEqual([]);
    expect(uncoveredQuestions(guide, ['Something new?'])).toEqual(['Something new?']);
  });
});

describe('guide helpers', () => {
  it('normalizes: trims, drops empty questions and sections, keeps ids unique', () => {
    const g = normalizeGuide({
      sections: [
        {
          id: 'a',
          title: '  Intro  ',
          minutes: 5.4,
          questions: [
            {
              id: 'x',
              text: '  Hello   there ',
              kind: 'open',
              probes: [' ', 'Why?'],
              options: ['a'],
              forQuestion: null,
            },
            { id: 'x', text: '   ', kind: 'open', probes: [], options: [], forQuestion: null },
            {
              id: 'x',
              text: 'Pick',
              kind: 'choice',
              probes: [],
              options: [' A ', ''],
              forQuestion: null,
            },
          ],
        },
        { id: 'b', title: 'Empty', minutes: 1, questions: [] },
      ],
    });
    expect(g.sections).toHaveLength(1);
    expect(g.sections[0]!.title).toBe('Intro');
    expect(g.sections[0]!.minutes).toBe(5);
    const [q1, q2] = g.sections[0]!.questions;
    expect(q1!.text).toBe('Hello there');
    expect(q1!.probes).toEqual(['Why?']);
    expect(q1!.options).toEqual([]); // open questions keep no options
    expect(q2!.options).toEqual(['A']);
    expect(q1!.id).not.toBe(q2!.id);
  });

  it('ignores off-limits terms shorter than three characters', () => {
    const { guide } = buildBasicGuide(input());
    expect(applyOffLimits(guide, ['ab']).removed).toBe(0);
  });

  it('exports Markdown', () => {
    const { guide } = buildBasicGuide(input());
    const md = guideToMarkdown('Checkout study', 'interview', guide);
    expect(md).toContain('# Checkout study: Interview guide');
    expect(md).toContain('## Welcome and consent (5 min)');
    expect(md).toContain('   - Probe: Can you give me an example?');
  });
});

describe('draft-study-guide task on Resigna Basic', () => {
  it('answers in the task’s own output shape', () => {
    const i = input();
    expect(draftStudyGuideV1.input.safeParse(i).success).toBe(true);
    const out = draftStudyGuide(i);
    const parsed = draftStudyGuideV1.output.safeParse(out);
    expect(parsed.success).toBe(true);
    const core = out.sections.find((s) => s.title.startsWith('Why do shoppers'))!;
    expect(core.questions[0]!.researchQuestion).toBe(1);
    expect(draftStudyGuideV1.evidenceIds(i)).toEqual([]);
  });

  it('is valid for every method', () => {
    for (const method of ['interview', 'survey', 'usability_test'] as const) {
      const out = draftStudyGuide(input({ method }));
      expect(draftStudyGuideV1.output.safeParse(out).success).toBe(true);
    }
  });
});

describe('guide run through the AI pipeline on Resigna Basic', () => {
  it('runs with no evidence, no cost and records the run', async () => {
    const { runTaskPipeline } = await import('@/modules/ai/server/pipeline');
    const { RulesProvider } = await import('@/modules/ai/providers/rules/rules.provider');
    const { DEFAULT_AI_SETTINGS } = await import('@/modules/ai/types');
    const runs: unknown[] = [];
    const result = await runTaskPipeline({
      task: draftStudyGuideV1,
      input: input({ method: 'survey' }),
      provider: new RulesProvider(),
      recorder: {
        start: async (run) => {
          runs.push(run);
          return 'run-1';
        },
        finish: async () => {},
      },
      guards: {
        settings: async () => ({
          ...DEFAULT_AI_SETTINGS,
          workspaceId: 'w',
          aiEnabled: true,
        }),
        spend: async () => 0,
        eligibleEvidenceIds: async () => new Set(),
      },
    });
    expect(result.runId).toBe('run-1');
    expect(result.usage.costUsd).toBe(0);
    expect(result.output.sections.length).toBeGreaterThan(1);
    expect((runs[0] as { evidenceIds: string[] }).evidenceIds).toEqual([]);
  });
});

describe('thin drafts', () => {
  it('treats a one-section reply as empty, so the engine looks again', () => {
    const thin = {
      sections: [
        {
          title: 'Welcome and Consent',
          minutes: 5,
          questions: [
            {
              text: 'Hello',
              kind: 'open' as const,
              probes: [],
              options: [],
              researchQuestion: null,
            },
            {
              text: 'Consent?',
              kind: 'open' as const,
              probes: [],
              options: [],
              researchQuestion: null,
            },
          ],
        },
      ],
    };
    expect(draftStudyGuideV1.output.safeParse(thin).success).toBe(true);
    expect(draftStudyGuideV1.isEmpty!(thin)).toBe(true);
  });

  it('accepts what Resigna Basic writes', () => {
    for (const method of ['interview', 'survey', 'usability_test'] as const) {
      expect(draftStudyGuideV1.isEmpty!(draftStudyGuide(input({ method })))).toBe(false);
    }
  });

  it('tells the engine how much to write', () => {
    const prompt = draftStudyGuideV1.buildPrompt(input({ sessionMinutes: 60 }));
    expect(prompt).toContain('Cover every research question');
    expect(prompt).toContain('at least 3 sections and 20 questions');
  });
});
