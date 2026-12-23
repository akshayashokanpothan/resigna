import { describe, expect, it } from 'vitest';
import type { FindingsBlock } from '@/modules/findings';
import {
  draftBlocks,
  isDisagreement,
  orderInsights,
  pageNumbers,
  personalDataCheck,
  repairDisagreement,
  type DraftInsight,
} from './findings-draft.domain';

const insight = (id: string, more: Partial<DraftInsight> = {}): DraftInsight => ({
  id,
  confidence: 'medium',
  people: ['P1'],
  interviews: ['s1'],
  quotes: 1,
  contradicting: 0,
  ...more,
});
const ids = () => {
  let n = 0;
  return () => `b${++n}`;
};

describe('findings draft', () => {
  it('puts the strongest first', () => {
    const list = [
      insight('low', { confidence: 'low', people: ['P1', 'P2', 'P3'] }),
      insight('few'),
      insight('many', { people: ['P1', 'P2'] }),
      insight('high', { confidence: 'high' }),
    ];
    expect(orderInsights(list).map((i) => i.id)).toEqual(['high', 'many', 'few', 'low']);
  });

  it('counts a person and an interview once', () => {
    expect(
      pageNumbers([
        insight('a', { people: ['P1', 'P2'], interviews: ['s1', 's2'], quotes: 3 }),
        insight('b', { people: ['P2'], interviews: ['s2'], quotes: 2 }),
      ]),
    ).toEqual({ insights: 2, quotes: 5, people: 2, interviews: 2 });
  });

  it('says under a finding when quotes push back', () => {
    const blocks = draftBlocks([insight('a', { contradicting: 2 }), insight('b')], ids());
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'insight', 'text', 'insight']);
    expect(blocks[2]!.text).toContain('2 quotes push back');
    expect(isDisagreement(blocks[2])).toBe(true);
  });
});

describe('repairDisagreement', () => {
  const heading: FindingsBlock = { id: 'h', kind: 'heading', text: 'What we found' };
  const a: FindingsBlock = { id: 'a', kind: 'insight', ref: 'x' };

  it('leaves a correct page alone', () => {
    const blocks = draftBlocks([insight('x', { contradicting: 1 })], ids());
    const result = repairDisagreement(blocks, new Map([[blocks[1]!.id, 1]]), ids());
    expect(result).toEqual({ blocks, changed: 0 });
  });

  it('adds, corrects and removes the note, and keeps a person’s own text', () => {
    const own: FindingsBlock = { id: 't', kind: 'text', text: 'My own note' };
    const added = repairDisagreement([heading, a, own], new Map([['a', 1]]), ids());
    expect(added.changed).toBe(1);
    expect(added.blocks.map((b) => b.id)).toEqual(['h', 'a', 'b1', 't']);

    const corrected = repairDisagreement(added.blocks, new Map([['a', 3]]), ids());
    expect(corrected.changed).toBe(1);
    expect(corrected.blocks[2]!.text).toContain('3 quotes push back');

    const removed = repairDisagreement(corrected.blocks, new Map(), ids());
    expect(removed).toEqual({ blocks: [heading, a, own], changed: 1 });
  });
});

describe('personalDataCheck', () => {
  it('finds contact details and flagged names, as whole words', () => {
    expect(personalDataCheck(['Write to jo@example.com'], []).result).toBe('attention');
    expect(personalDataCheck(['Ann said no.'], ['Ann']).result).toBe('attention');
    expect(personalDataCheck(['People were annoyed.'], ['Ann'])).toEqual({
      id: 'personal',
      result: 'ok',
      detail: '0 found',
    });
  });

  it('copes with symbols in a flagged detail', () => {
    expect(personalDataCheck(['Call (0)20 now'], ['(0)20']).result).toBe('attention');
  });
});
