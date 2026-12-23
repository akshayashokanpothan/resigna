import { describe, expect, it } from 'vitest';
import {
  currentStep,
  findingsIntro,
  insightDoubt,
  PREPARE_FINDINGS_STEPS,
  runLine,
  runsForHome,
  sortRuns,
  stepEngine,
  STEP_LABELS,
} from './run.domain';
import type { ReviewQuote, RunStatus, StepStatus } from '../types/run.types';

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
