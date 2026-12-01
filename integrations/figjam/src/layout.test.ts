import { describe, expect, it } from 'vitest';
import {
  cardKey,
  desiredCards,
  keyHash,
  NOT_IN_A_THEME,
  planBoard,
  quoteText,
  syncPayload,
  type Board,
  type ExistingCard,
} from './layout';

const P = 'p1';
const board: Board = {
  cursor: 7,
  themes: [
    { id: 't1', name: 'Trust', description: null },
    { id: 't2', name: 'Speed', description: null },
  ],
  observations: [
    {
      id: 'o1',
      content: 'People double-check totals',
      kind: null,
      themeIds: ['t1'],
      quoteIds: ['q1', 'q2'],
    },
    {
      id: 'o2',
      content: 'Loading feels slow',
      kind: null,
      themeIds: ['t1', 't2'],
      quoteIds: ['q1'],
    },
    { id: 'o3', content: 'Nobody uses export', kind: null, themeIds: [], quoteIds: [] },
  ],
  quotes: [
    {
      id: 'q1',
      content: 'I never trust the first number',
      participant: 'P03',
      sourceId: 's1',
      sourceTitle: 'Interview 2',
    },
    {
      id: 'q2',
      content: 'It  takes\nforever',
      participant: null,
      sourceId: null,
      sourceTitle: null,
    },
  ],
};

function existing(
  over: Partial<ExistingCard> & Pick<ExistingCard, 'kind' | 'itemId' | 'themeId' | 'nodeId'>,
): ExistingCard {
  return { text: '', sectionNodeId: null, x: 0, y: 0, width: 240, height: 240, ...over };
}

describe('desiredCards', () => {
  const cards = desiredCards(board, P);
  const keys = cards.map((c) => c.key);

  it('makes a section per theme and one for observations without a theme', () => {
    expect(cards.filter((c) => c.kind === 'theme').map((c) => c.text)).toEqual([
      'Trust',
      'Speed',
      NOT_IN_A_THEME,
    ]);
  });

  it('puts an observation in every theme it belongs to', () => {
    expect(keys).toContain('observation:o2:t1');
    expect(keys).toContain('observation:o2:t2');
    expect(keys).toContain('observation:o3:');
  });

  it('places a quote once per section, under the first observation that links it', () => {
    const q1InTrust = cards.filter((c) => c.key === 'evidence:q1:t1');
    expect(q1InTrust).toHaveLength(1);
    expect(q1InTrust[0]!.ownerKey).toBe('observation:o1:t1');
    expect(keys).toContain('evidence:q1:t2');
  });

  it('writes quotes with the participant code and links them to the source', () => {
    const q1 = cards.find((c) => c.key === 'evidence:q1:t1')!;
    expect(q1.text).toBe('“I never trust the first number”\n— P03 · Interview 2');
    expect(q1.linkPath).toBe('/projects/p1/sources/s1?evidence=q1');
    expect(quoteText(board.quotes[1]!)).toBe('“It takes forever”');
  });
});

describe('planBoard', () => {
  const desired = desiredCards(board, P);

  it('lays out an empty page: sections in a row, stickies inside', () => {
    const plan = planBoard(desired, [], new Set(), { x: 0, y: 0 });
    expect(plan.create).toHaveLength(desired.length);
    const sections = plan.create.filter((c) => c.kind === 'theme');
    expect(sections.map((s) => s.y)).toEqual([0, 0, 0]);
    expect(new Set(sections.map((s) => s.x)).size).toBe(3);
    const q = plan.create.find((c) => c.key === 'evidence:q1:t1')!;
    const owner = plan.create.find((c) => c.key === 'observation:o1:t1')!;
    expect(q.x).toBe(owner.x);
    expect(q.y).toBeGreaterThan(owner.y);
    expect(plan.remove).toEqual([]);
  });

  it('keeps existing cards where people put them, fixes their words, removes what is gone', () => {
    const cur: ExistingCard[] = [
      existing({
        kind: 'theme',
        itemId: 't1',
        themeId: 't1',
        nodeId: 'S1',
        text: 'Trust',
        x: 500,
        y: 500,
        width: 1200,
        height: 600,
      }),
      existing({
        kind: 'observation',
        itemId: 'o1',
        themeId: 't1',
        nodeId: 'N1',
        text: 'old words',
        sectionNodeId: 'S1',
        x: 80,
        y: 120,
      }),
      existing({
        kind: 'observation',
        itemId: 'gone',
        themeId: 't1',
        nodeId: 'N2',
        text: 'x',
        sectionNodeId: 'S1',
      }),
    ];
    const plan = planBoard(desired, cur, new Set(), { x: 0, y: 0 });
    expect(plan.update).toEqual([
      { nodeId: 'N1', key: 'observation:o1:t1', text: 'People double-check totals' },
    ]);
    expect(plan.remove).toEqual(['N2']);
    expect(plan.create.find((c) => c.key === 'theme:t1:t1')).toBeUndefined();
    // New stickies in the existing section go below what is there.
    const o2 = plan.create.find((c) => c.key === 'observation:o2:t1')!;
    expect(o2.y).toBeGreaterThanOrEqual(120 + 240);
    // New sections go below the existing ones.
    const speed = plan.create.find((c) => c.key === 'theme:t2:t2')!;
    expect(speed.y).toBeGreaterThan(500 + 600);
    expect(speed.x).toBe(500);
  });

  it('does not put back a sticky someone deleted, unless asked to place everything again', () => {
    const placed = new Set([keyHash('observation:o3:'), keyHash('theme:none:')]);
    const plan = planBoard(desired, [], placed, { x: 0, y: 0 });
    expect(plan.create.find((c) => c.key === 'observation:o3:')).toBeUndefined();
    expect(plan.create.find((c) => c.key === 'theme:none:')).toBeUndefined();
    const again = planBoard(desired, [], new Set(), { x: 0, y: 0 });
    expect(again.create.find((c) => c.key === 'observation:o3:')).toBeDefined();
  });

  it('stacks a quote below its observation using the measured height', () => {
    const tall = new Map([['observation:o1:t1', 400]]);
    const plan = planBoard(desired, [], new Set(), { x: 0, y: 0 }, tall);
    const owner = plan.create.find((c) => c.key === 'observation:o1:t1')!;
    const q = plan.create.find((c) => c.key === 'evidence:q1:t1')!;
    expect(q.y).toBeGreaterThanOrEqual(owner.y + 400);
  });

  it('turns copies of a Resigna sticky into plain stickies', () => {
    const cur: ExistingCard[] = [
      existing({
        kind: 'observation',
        itemId: 'o1',
        themeId: 't1',
        nodeId: 'A',
        text: 'People double-check totals',
      }),
      existing({
        kind: 'observation',
        itemId: 'o1',
        themeId: 't1',
        nodeId: 'B',
        text: 'People double-check totals',
      }),
    ];
    const plan = planBoard(desired, cur, new Set(), { x: 0, y: 0 });
    expect(plan.untag).toEqual(['B']);
    expect(plan.remove).not.toContain('A');
  });
});

describe('syncPayload', () => {
  it('sends every card once, with its section, and leaves out the no-theme section', () => {
    const nodes = syncPayload([
      existing({ kind: 'theme', itemId: 't1', themeId: 't1', nodeId: 'S1', x: 10.4 }),
      existing({ kind: 'theme', itemId: 'none', themeId: null, nodeId: 'S0' }),
      existing({ kind: 'evidence', itemId: 'q1', themeId: 't1', nodeId: 'E1' }),
      existing({ kind: 'evidence', itemId: 'q1', themeId: 't1', nodeId: 'E2' }),
    ]);
    expect(nodes.map((n) => n.externalNodeId)).toEqual(['S1', 'E1']);
    expect(nodes[0]).toMatchObject({ type: 'theme', themeId: null, x: 10 });
    expect(nodes[1]).toMatchObject({ type: 'evidence', itemId: 'q1', themeId: 't1' });
  });

  it('keys cards by kind, item and section', () => {
    expect(cardKey({ kind: 'observation', itemId: 'o', themeId: null })).toBe('observation:o:');
  });
});
