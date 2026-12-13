import { describe, expect, it } from 'vitest';
import {
  checkpointSummary,
  checkpointTitle,
  groupByDay,
  impactLines,
  isEmptyDiff,
} from './history.domain';
import type { CheckpointDiff } from './history.types';

const diff = (over: Partial<CheckpointDiff> = {}): CheckpointDiff => ({
  checkpointId: 'c',
  restored: 0,
  removed: 0,
  statusChanged: 0,
  linksRestored: 0,
  linksRemoved: 0,
  items: [],
  themes: [],
  insightsAtRisk: [],
  ...over,
});

describe('checkpoint titles', () => {
  it('uses the label for named versions and the reason otherwise', () => {
    expect(checkpointTitle({ kind: 'named', reason: 'manual', label: 'Before cleanup' })).toBe(
      'Before cleanup',
    );
    expect(checkpointTitle({ kind: 'auto', reason: 'before_ai', label: null })).toBe(
      'Before AI extraction',
    );
    expect(checkpointTitle({ kind: 'safety', reason: 'before_restore', label: null })).toBe(
      'Before a restore',
    );
    expect(checkpointTitle({ kind: 'auto', reason: 'daily', label: null })).toBe(
      'Daily checkpoint',
    );
  });

  it('summarises counts', () => {
    expect(checkpointSummary({ quoteCount: 1, acceptedCount: 1 })).toBe('1 quote · 1 accepted');
    expect(checkpointSummary({ quoteCount: 22, acceptedCount: 19 })).toBe(
      '22 quotes · 19 accepted',
    );
  });
});

describe('groupByDay', () => {
  it('groups under Today, Yesterday and a date, keeping order', () => {
    const now = new Date(2026, 11, 13, 12);
    const groups = groupByDay(
      [
        { createdAt: new Date(2026, 11, 13, 9).toISOString() },
        { createdAt: new Date(2026, 11, 13, 8).toISOString() },
        { createdAt: new Date(2026, 11, 12, 17).toISOString() },
        { createdAt: new Date(2026, 11, 10, 8).toISOString() },
      ],
      now,
    );
    expect(groups.map((g) => g.label.split(',')[0])).toEqual(['Today', 'Yesterday', 'Thu']);
    expect(groups[0]?.items).toHaveLength(2);
  });
});

describe('diff helpers', () => {
  it('knows when a restore changes nothing', () => {
    expect(isEmptyDiff(diff())).toBe(true);
    expect(isEmptyDiff(diff({ statusChanged: 1 }))).toBe(false);
  });

  it('explains the knock-on effects', () => {
    const lines = impactLines(
      diff({
        removed: 3,
        themes: [{ id: 't', name: 'Onboarding', lose: 1 }],
        insightsAtRisk: [{ id: 'i', statement: 'x' }],
      }),
    );
    expect(lines).toHaveLength(3);
    expect(lines[0]!).toContain('Onboarding');
    expect(lines[0]!).toContain('1 accepted quote');
    expect(lines[2]!).toContain('3 stickies');
    expect(impactLines(diff())).toEqual([]);
  });
});
