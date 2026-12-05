import { describe, expect, it } from 'vitest';
import type { Evidence } from '../types/knowledge.types';
import { rankEvidence, scoreEvidence, strengthOf, TOP_PICKS } from './evidence-review.domain';

function ev(id: string, content: string, start: number | null = null): Evidence {
  return {
    id,
    projectId: 'p',
    sourceId: 's',
    participantId: null,
    evidenceType: 'quote',
    content,
    startOffset: start,
    endOffset: start == null ? null : start + content.length,
    startMs: null,
    speaker: null,
    origin: 'ai',
    validationStatus: 'suggested',
    aiRationale: null,
    createdAt: '2026-12-05T00:00:00Z',
    tags: [],
    observationIds: [],
  } as unknown as Evidence;
}

describe('scoreEvidence', () => {
  it('rates a whole first-person thought with a reason above a fragment', () => {
    const good = ev(
      'a',
      'I could not get into the tools on day one because nobody had set up my access.',
    );
    const bad = ev('b', 'so I');
    expect(scoreEvidence(good)).toBeGreaterThan(scoreEvidence(bad));
    expect(strengthOf(scoreEvidence(good))).toBe('strong');
    expect(strengthOf(scoreEvidence(bad))).toBe('weak');
  });
});

describe('rankEvidence', () => {
  it('puts the best first and marks repeats as duplicates at the end', () => {
    const long = ev(
      'long',
      'I wish the wiki was up to date because I kept following old steps.',
      0,
    );
    const inside = ev('in', 'the wiki was up to date', 12);
    const other = ev('o', 'My buddy helped me find the right people, which was useful.', 200);
    const ranked = rankEvidence([inside, other, long]);
    expect(ranked[ranked.length - 1]).toMatchObject({
      evidence: { id: 'in' },
      duplicateOf: 'long',
    });
    expect(ranked.filter((r) => !r.duplicateOf).map((r) => r.evidence.id)).toEqual(
      expect.arrayContaining(['long', 'o']),
    );
  });
  it('keeps TOP_PICKS at five', () => {
    expect(TOP_PICKS).toBe(5);
  });
});
