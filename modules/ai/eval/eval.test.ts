import { describe, expect, it } from 'vitest';
import { RulesProvider } from '../providers/rules/rules.provider';
import { freelanceInvoicing } from './fixtures/freelance-invoicing';
import { runEval } from './run-eval';

/**
 * The evaluation set. Grounding rules must hold for every engine. Recall floors
 * are Resigna Basic's scores today: a change that lowers one fails here, and a
 * change that raises one should raise the floor with it.
 */
describe('AI evaluation set', () => {
  it('Resigna Basic stays grounded and keeps its recall on “Freelance invoicing”', async () => {
    const report = await runEval(new RulesProvider(), freelanceInvoicing);
    if (process.env.EVAL_REPORT) console.info(JSON.stringify(report, null, 2));
    expect(report.errors).toEqual([]);
    expect(report.counts.quotes).toBeGreaterThan(0);
    expect(report.counts.observations).toBeGreaterThan(0);
    expect(report.counts.themes).toBeGreaterThan(0);
    expect(report.counts.insights).toBeGreaterThan(0);
    expect(report.counts.patterns).toBeGreaterThan(0);
    // Floors: Resigna Basic on 30 Nov 2026 found 11 of 12 quotes, all 3 pieces of
    // personal data and 2 of 4 patterns (it misses “chase” and the short word “tax”).
    expect(report.recall.quotes).toBeGreaterThanOrEqual(0.9);
    expect(report.recall.personalData).toBe(1);
    expect(report.recall.patterns).toBeGreaterThanOrEqual(0.5);
  });
});
