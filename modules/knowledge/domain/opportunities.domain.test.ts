import { describe, expect, it } from 'vitest';
import type { Decision, Opportunity } from '../types/knowledge.types';
import {
  sortDecisions,
  sortOpportunities,
  supersedeCandidates,
  usageByInsight,
} from './opportunities.domain';

const opp = (id: string, over: Partial<Opportunity> = {}): Opportunity => ({
  id,
  projectId: 'p',
  kind: 'how_might_we',
  title: id,
  description: null,
  priority: null,
  origin: 'human',
  validationStatus: 'accepted',
  aiRationale: null,
  createdAt: '2026-11-30T00:00:00Z',
  insightIds: [],
  decisionIds: [],
  ...over,
});
const dec = (id: string, over: Partial<Decision> = {}): Decision => ({
  id,
  projectId: 'p',
  title: id,
  rationale: null,
  status: 'proposed',
  decidedAt: null,
  supersededBy: null,
  createdAt: '2026-11-30T00:00:00Z',
  insightIds: [],
  opportunityIds: [],
  ...over,
});

describe('opportunities and decisions (Phase 6a)', () => {
  it('sorts suggestions first, then now, next, later, none', () => {
    const list = [
      opp('none'),
      opp('later', { priority: 'later' }),
      opp('now', { priority: 'now' }),
      opp('ai', { validationStatus: 'suggested' }),
      opp('next', { priority: 'next' }),
    ];
    expect(sortOpportunities(list).map((o) => o.id)).toEqual([
      'ai',
      'now',
      'next',
      'later',
      'none',
    ]);
  });

  it('puts superseded decisions last, newest first otherwise', () => {
    const list = [
      dec('old', { status: 'superseded', createdAt: '2026-11-30T03:00:00Z' }),
      dec('a', { createdAt: '2026-11-30T01:00:00Z' }),
      dec('b', { status: 'accepted', createdAt: '2026-11-30T02:00:00Z' }),
    ];
    expect(sortDecisions(list).map((d) => d.id)).toEqual(['b', 'a', 'old']);
  });

  it('maps each insight to the accepted opportunities and decisions that rest on it', () => {
    const usage = usageByInsight(
      [
        opp('o1', { insightIds: ['i1'] }),
        opp('o2', { insightIds: ['i1'], validationStatus: 'suggested' }),
      ],
      [dec('d1', { insightIds: ['i1', 'i2'] })],
    );
    expect(usage.get('i1')?.opportunities.map((o) => o.id)).toEqual(['o1']);
    expect(usage.get('i1')?.decisions.map((d) => d.id)).toEqual(['d1']);
    expect(usage.get('i2')?.opportunities).toEqual([]);
    expect(usage.has('i3')).toBe(false);
  });

  it('offers only other, current decisions as the replacement', () => {
    const d1 = dec('d1');
    expect(
      supersedeCandidates(d1, [d1, dec('d2'), dec('d3', { status: 'superseded' })]).map(
        (d) => d.id,
      ),
    ).toEqual(['d2']);
  });
});
