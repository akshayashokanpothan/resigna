import { describe, expect, it } from 'vitest';
import {
  canFinishOnRules,
  currentStep,
  findingsIntro,
  insightDoubt,
  moreToSpend,
  needsPerson,
  optionsFor,
  planSteps,
  PREPARE_FINDINGS_STEPS,
  runLine,
  runsForHome,
  settleClaims,
  sortRuns,
  stepEngine,
  STEP_LABELS,
  voicesLine,
} from './run.domain';
import type { PlanFacts, ReviewQuote, RunClaim, RunStatus, StepStatus } from '../types/run.types';

const quotes = (...people: (string | null)[]): ReviewQuote[] =>
  people.map((participant, i) => ({
    id: `${participant}-${i}`,
    text: 'q',
    participant,
    source: 's',
    sourceId: 's',
  }));

describe('the fixed plan', () => {
  it('stops for a person before insights and before the findings page', () => {
    const at = (k: (typeof PREPARE_FINDINGS_STEPS)[number]) => PREPARE_FINDINGS_STEPS.indexOf(k);
    expect(at('review_evidence')).toBeLessThan(at('insights'));
    expect(at('review_insights')).toBeLessThan(at('findings'));
    expect(at('check')).toBe(PREPARE_FINDINGS_STEPS.length - 1);
  });

  it('names who does each step', () => {
    expect(stepEngine('read', 'Motif')).toBe('Motif');
    expect(stepEngine('check', 'Motif')).toBe('Rules');
    expect(stepEngine('review_insights', 'Motif')).toBe('You');
    expect(PREPARE_FINDINGS_STEPS.every((k) => STEP_LABELS[k])).toBe(true);
  });
});

describe('a plan with choices', () => {
  const facts: PlanFacts = {
    engine: 'Motif',
    free: false,
    readable: 7,
    total: 8,
    toRead: 2,
    deepLeft: 3,
    claims: true,
    linear: true,
  };
  const engines = (f: PlanFacts, chosen: { chorus?: boolean; tickets?: boolean }) =>
    Object.fromEntries(planSteps(f, optionsFor(f, chosen)).map((s) => [s.kind, s.engine]));

  it('uses Chorus and ends with tickets when both are chosen', () => {
    expect(engines(facts, { chorus: true, tickets: true })).toMatchObject({
      read: 'Motif',
      insights: 'Chorus',
      findings: 'Motif',
      check: 'Chorus and rules',
      review_tickets: 'You',
    });
  });
  it('leaves both out when they are switched off', () => {
    const e = engines(facts, {});
    expect(e['insights']).toBe('Motif');
    expect(e).not.toHaveProperty('review_tickets');
  });
  it('gives nothing the workspace does not have, whatever was chosen', () => {
    const none = { ...facts, deepLeft: 0, linear: false };
    expect(optionsFor(none, { chorus: true, tickets: true })).toMatchObject({
      chorus: false,
      tickets: false,
    });
    const basic = { ...facts, engine: 'Resigna Basic', free: true, deepLeft: null, claims: false };
    expect(engines(basic, { chorus: true })).toMatchObject({ findings: 'Rules', check: 'Rules' });
  });
});

describe('the spending limit', () => {
  it('offers rules only for the closing steps, which also ask for less', () => {
    expect(canFinishOnRules('insights')).toBe(false);
    expect(canFinishOnRules('check')).toBe(true);
    expect(moreToSpend('insights')).toBe(0.6);
    expect(moreToSpend('check')).toBe(0.2);
  });
  it('counts as waiting for a person, unlike a pause they chose', () => {
    expect(needsPerson({ status: 'paused', pauseReason: 'limit' })).toBe(true);
    expect(needsPerson({ status: 'paused', pauseReason: 'person' })).toBe(false);
  });
});

describe('settleClaims', () => {
  const check = { id: 'claims' as const, result: 'attention' as const, detail: '' };
  const claim = (status: RunClaim['status']): RunClaim => ({
    insightId: status,
    statement: 's',
    why: 'w',
    suggestion: 'x',
    quoteIds: [],
    status,
  });
  it('asks for attention until every claim is answered', () => {
    expect(settleClaims([check], [claim('open'), claim('used')])[0]).toMatchObject({
      result: 'attention',
      label: '1 finding says more than its quotes',
    });
    expect(settleClaims([check], [claim('kept'), claim('used')])[0]!.result).toBe('fixed');
  });
});

describe('currentStep', () => {
  const steps = (...s: StepStatus[]) => s.map((status, i) => ({ status, position: i + 1 }));
  it('is the first step that is not done or skipped, whatever the order', () => {
    expect(currentStep(steps('done', 'skipped', 'waiting', 'todo').reverse())?.position).toBe(3);
  });
  it('is null when everything is done', () => {
    expect(currentStep(steps('done', 'skipped'))).toBeNull();
  });
});

describe('insightDoubt', () => {
  it('stands behind an insight two people share', () => {
    expect(insightDoubt({ supports: quotes('P1', 'P2'), contradicts: [] }, 7)).toBeNull();
  });
  it('doubts one voice', () => {
    expect(insightDoubt({ supports: quotes('P5', 'P5'), contradicts: [] }, 7)).toBe(
      'Both quotes come from one person.',
    );
    expect(insightDoubt({ supports: quotes('P5'), contradicts: [] }, 7)).toMatch(/single quote/);
  });
  it('does not hold one voice against a study of one', () => {
    expect(insightDoubt({ supports: quotes('P1'), contradicts: [] }, 1)).toBeNull();
  });
  it('doubts when as many people disagree as agree', () => {
    expect(
      insightDoubt({ supports: quotes('P1', 'P2'), contradicts: quotes('P3', 'P4') }, 7),
    ).toMatch(/disagree/);
    expect(insightDoubt({ supports: quotes('P1', 'P2'), contradicts: quotes('P3') }, 7)).toBeNull();
  });
  it('hears each survey answer, not the one person the file is under', () => {
    const answers = quotes('S1', 'S1', 'S1').map((q) => ({ ...q, survey: true }));
    expect(insightDoubt({ supports: answers, contradicts: [] }, 7)).toBeNull();
    expect(insightDoubt({ supports: answers.slice(0, 1), contradicts: [] }, 7)).toMatch(/single/);
    expect(insightDoubt({ supports: answers, contradicts: quotes('P1', 'P2') }, 7)).toBeNull();
    expect(voicesLine(answers)).toBe('3 quotes from a survey');
    expect(voicesLine([...quotes('P1', 'P2'), ...answers])).toBe(
      '5 quotes from 2 people and a survey',
    );
    expect(voicesLine(quotes('P1', 'P1'))).toBe('2 quotes from 1 person');
    expect(voicesLine(quotes(null))).toBe('1 quote');
  });
  it('doubts an insight whose quotes are gone', () => {
    expect(insightDoubt({ supports: [], contradicts: [] }, 7)).toMatch(/no quotes/);
  });
});

it('puts runs that need a person first', () => {
  const run = (status: RunStatus, createdAt: string) => ({ status, createdAt });
  expect(
    sortRuns([
      run('finished', '3'),
      run('working', '2'),
      run('waiting', '1'),
      run('finished', '4'),
    ]).map((r) => r.status + r.createdAt),
  ).toEqual(['waiting1', 'working2', 'finished4', 'finished3']);
});

it('writes an intro that only counts', () => {
  expect(findingsIntro({ insights: 1, people: 1, interviews: 2, study: 'Checkout' })).toBe(
    '1 finding from 2 interviews with 1 person in “Checkout”. Every finding links to the quotes behind it.',
  );
});

describe('runs in lists', () => {
  const now = Date.parse('2026-12-24T10:00:00Z');
  const run = (status: RunStatus, finishedAt: string | null = null) => ({ status, finishedAt });

  it('shows open runs on Home, and ended ones for a day', () => {
    const shown = runsForHome(
      [
        run('waiting'),
        run('paused'),
        run('finished', '2026-12-24T01:00:00Z'),
        run('finished', '2026-12-22T01:00:00Z'),
        run('stopped', '2026-12-24T09:00:00Z'),
      ],
      now,
    );
    expect(shown.map((r) => r.status)).toEqual(['waiting', 'paused', 'finished']);
  });

  it('says what a waiting run needs', () => {
    const steps = [
      { kind: 'review_evidence' as const, status: 'done' as const, position: 4 },
      { kind: 'review_insights' as const, status: 'waiting' as const, position: 6 },
    ];
    expect(runLine({ status: 'waiting', studyTitle: 'Checkout', steps })).toBe(
      'Review insights from “Checkout”',
    );
  });
});
