import { describe, expect, it } from 'vitest';
import {
  cardKey,
  desiredCards,
  detectChanges,
  keyHash,
  NOT_IN_A_THEME,
  opSignature,
  planBoard,
  quoteText,
  splitCopies,
  syncPayload,
  tagsAfterApply,
  type Board,
  type BoardOp,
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

  it('keeps the copy that is still in its own section, and leaves copies alone', () => {
    const cur: ExistingCard[] = [
      existing({ kind: 'theme', itemId: 't1', themeId: 't1', nodeId: 'S1', text: 'Trust' }),
      existing({
        kind: 'observation',
        itemId: 'o1',
        themeId: 't1',
        nodeId: 'B',
        text: 'People double-check totals',
      }),
      existing({
        kind: 'observation',
        itemId: 'o1',
        themeId: 't1',
        nodeId: 'A',
        text: 'People double-check totals',
        sectionNodeId: 'S1',
      }),
    ];
    const plan = planBoard(desired, cur, new Set(), { x: 0, y: 0 });
    expect(plan.untag).toEqual([]);
    expect(plan.remove).not.toContain('A');
    expect(plan.remove).not.toContain('B');
    expect(splitCopies(cur).cards.get('observation:o1:t1')?.nodeId).toBe('A');
  });

  it('keeps a section renamed on the board, and puts back edits to accepted words', () => {
    const cur: ExistingCard[] = [
      existing({
        kind: 'theme',
        itemId: 't1',
        themeId: 't1',
        nodeId: 'S1',
        text: 'Trust issues',
        seen: 'Trust',
      }),
      existing({
        kind: 'observation',
        itemId: 'o1',
        themeId: 't1',
        nodeId: 'A',
        text: 'Changed here',
        seen: 'People double-check totals',
        sectionNodeId: 'S1',
      }),
    ];
    const plan = planBoard(desired, cur, new Set(), { x: 0, y: 0 });
    expect(plan.update.map((u) => u.nodeId)).toEqual(['A']);
    expect(plan.retag).toEqual([]);
  });

  it('keeps edits to a sticky waiting for review, and remembers Resigna’s words', () => {
    const b: Board = {
      ...board,
      observations: [{ ...board.observations[0]!, status: 'suggested' }],
    };
    const d = desiredCards(b, P);
    const cur: ExistingCard[] = [
      existing({ kind: 'theme', itemId: 't1', themeId: 't1', nodeId: 'S1', text: 'Trust' }),
      existing({
        kind: 'observation',
        itemId: 'o1',
        themeId: 't1',
        nodeId: 'A',
        text: 'People double-check\ntotals twice',
        seen: 'People double-check totals',
        draft: true,
        sectionNodeId: 'S1',
      }),
    ];
    const plan = planBoard(d, cur, new Set(), { x: 0, y: 0 });
    expect(plan.update).toEqual([]);
    expect(plan.retag).toEqual([{ nodeId: 'S1', seen: 'Trust', draft: false }]);
  });

  it('marks a sticky reviewed once Resigna accepts it', () => {
    const cur: ExistingCard[] = [
      existing({
        kind: 'observation',
        itemId: 'o1',
        themeId: 't1',
        nodeId: 'A',
        text: 'People double-check totals',
        seen: 'People double-check totals',
        draft: true,
      }),
    ];
    const plan = planBoard(desired, cur, new Set(), { x: 0, y: 0 });
    expect(plan.retag).toContainEqual({
      nodeId: 'A',
      seen: 'People double-check totals',
      draft: false,
    });
  });
});

describe('detectChanges', () => {
  const sections: ExistingCard[] = [
    existing({
      kind: 'theme',
      itemId: 't1',
      themeId: 't1',
      nodeId: 'S1',
      text: 'Trust',
      seen: 'Trust',
    }),
    existing({
      kind: 'theme',
      itemId: 't2',
      themeId: 't2',
      nodeId: 'S2',
      text: 'Speed',
      seen: 'Speed',
    }),
    existing({
      kind: 'theme',
      itemId: 'none',
      themeId: null,
      nodeId: 'S0',
      text: NOT_IN_A_THEME,
      seen: NOT_IN_A_THEME,
    }),
  ];
  const obs = (over: Partial<ExistingCard>): ExistingCard =>
    existing({
      kind: 'observation',
      itemId: 'o1',
      themeId: 't1',
      nodeId: 'A',
      text: 'People double-check totals',
      seen: 'People double-check totals',
      sectionNodeId: 'S1',
      ...over,
    });

  it('finds nothing on an unchanged board', () => {
    expect(detectChanges([...sections, obs({})], [])).toEqual({ ops: [], ignore: [] });
  });

  it('renames a theme when its section is renamed, but not the no-theme section', () => {
    const cur = sections.map((s) => ({ ...s, text: s.text + ' (new)' }));
    expect(detectChanges(cur, []).ops).toEqual([
      { op: 'rename_theme', nodeId: 'S1', themeId: 't1', name: 'Trust (new)' },
      { op: 'rename_theme', nodeId: 'S2', themeId: 't2', name: 'Speed (new)' },
    ]);
  });

  it('moves an observation dragged to another section, or out of every theme', () => {
    expect(detectChanges([...sections, obs({ sectionNodeId: 'S2' })], []).ops).toEqual([
      { op: 'move', nodeId: 'A', observationId: 'o1', from: 't1', to: 't2' },
    ]);
    expect(detectChanges([...sections, obs({ sectionNodeId: 'S0' })], []).ops).toEqual([
      { op: 'move', nodeId: 'A', observationId: 'o1', from: 't1', to: null },
    ]);
  });

  it('only saves the layout when a sticky is dragged onto the page', () => {
    expect(detectChanges([...sections, obs({ sectionNodeId: null })], []).ops).toEqual([]);
  });

  it('turns an Alt-drag copy into another section into a copy in Resigna', () => {
    const r = detectChanges([...sections, obs({}), obs({ nodeId: 'B', sectionNodeId: 'S2' })], []);
    expect(r.ops).toEqual([
      { op: 'move', nodeId: 'B', observationId: 'o1', from: 't1', to: 't2', keep: true },
    ]);
    expect(r.ignore).toEqual([]);
  });

  it('turns other copies into plain stickies', () => {
    const r = detectChanges(
      [
        ...sections,
        obs({}),
        obs({ nodeId: 'B' }),
        obs({ nodeId: 'C', themeId: 't2', sectionNodeId: 'S2' }),
        obs({ nodeId: 'D', sectionNodeId: 'S2' }),
        existing({
          kind: 'evidence',
          itemId: 'q1',
          themeId: 't1',
          nodeId: 'E1',
          sectionNodeId: 'S1',
        }),
        existing({
          kind: 'evidence',
          itemId: 'q1',
          themeId: 't1',
          nodeId: 'E2',
          sectionNodeId: 'S2',
        }),
      ],
      [],
    );
    expect(r.ops).toEqual([]);
    expect(r.ignore.sort()).toEqual(['B', 'D', 'E2']);
  });

  it('suggests a named new section and new stickies in sections, not on the page', () => {
    const r = detectChanges(sections, [
      { nodeId: 'N1', type: 'section', text: 'Section 3', sectionNodeId: null },
      { nodeId: 'N2', type: 'section', text: ' Waiting times ', sectionNodeId: null },
      { nodeId: 'K1', type: 'sticky', text: 'Queues at the desk', sectionNodeId: 'N2' },
      { nodeId: 'K2', type: 'sticky', text: 'In an unnamed section', sectionNodeId: 'N1' },
      { nodeId: 'K3', type: 'sticky', text: ' Trusts the app\n', sectionNodeId: 'S1' },
      { nodeId: 'K4', type: 'sticky', text: 'Loose', sectionNodeId: null },
      { nodeId: 'K5', type: 'sticky', text: '   ', sectionNodeId: 'S1' },
      { nodeId: 'K6', type: 'sticky', text: 'No theme yet', sectionNodeId: 'S0' },
    ]);
    expect(r.ops).toEqual([
      { op: 'create_theme', nodeId: 'N2', name: 'Waiting times' },
      {
        op: 'create_observation',
        nodeId: 'K1',
        content: 'Queues at the desk',
        themeId: null,
        themeNodeId: 'N2',
      },
      { op: 'create_observation', nodeId: 'K3', content: 'Trusts the app', themeId: 't1' },
      { op: 'create_observation', nodeId: 'K6', content: 'No theme yet', themeId: null },
    ]);
  });

  it('sends a moved sticky into a new section in the same batch', () => {
    const r = detectChanges(
      [...sections, obs({ sectionNodeId: 'N2' })],
      [{ nodeId: 'N2', type: 'section', text: 'Waiting', sectionNodeId: null }],
    );
    expect(r.ops).toEqual([
      { op: 'create_theme', nodeId: 'N2', name: 'Waiting' },
      { op: 'move', nodeId: 'A', observationId: 'o1', from: 't1', to: null, toNodeId: 'N2' },
    ]);
  });

  it('sends edits to a sticky waiting for review, not to accepted ones', () => {
    const ops = detectChanges(
      [
        ...sections,
        obs({ draft: true, text: 'Edited words' }),
        obs({ itemId: 'o2', nodeId: 'X', text: 'Edited too' }),
      ],
      [],
    ).ops;
    expect(ops).toEqual([
      { op: 'edit_observation', nodeId: 'A', observationId: 'o1', content: 'Edited words' },
    ]);
  });

  it('does not send a change Resigna turned down again', () => {
    const cur = [...sections, obs({ sectionNodeId: 'S2' })];
    const first = detectChanges(cur, []).ops;
    const skip = new Set(first.map(opSignature));
    expect(detectChanges(cur, [], skip).ops).toEqual([]);
  });
});

describe('tagsAfterApply', () => {
  it('tags new items, moves stickies to their new theme, and remembers what was turned down', () => {
    const ops: BoardOp[] = [
      { op: 'create_theme', nodeId: 'N2', name: 'Waiting' },
      {
        op: 'create_observation',
        nodeId: 'K1',
        content: 'Queues',
        themeId: null,
        themeNodeId: 'N2',
      },
      { op: 'move', nodeId: 'A', observationId: 'o1', from: 't1', to: null, toNodeId: 'N2' },
      { op: 'rename_theme', nodeId: 'S1', themeId: 't1', name: 'Trust issues' },
      { op: 'move', nodeId: 'B', observationId: 'o2', from: 't1', to: 'gone' },
    ];
    const results = [
      { nodeId: 'N2', op: 'create_theme', applied: true, id: 'T9' },
      { nodeId: 'K1', op: 'create_observation', applied: true, id: 'O9' },
      { nodeId: 'A', op: 'move', applied: true, id: 'o1' },
      { nodeId: 'S1', op: 'rename_theme', applied: true, id: 't1' },
      { nodeId: 'B', op: 'move', applied: false, id: null },
    ];
    const { tags, failed } = tagsAfterApply(ops, results);
    expect(tags).toEqual([
      {
        nodeId: 'N2',
        patch: { kind: 'theme', itemId: 'T9', themeId: 'T9', seen: 'Waiting', draft: true },
      },
      {
        nodeId: 'K1',
        patch: { kind: 'observation', itemId: 'O9', themeId: 'T9', seen: 'Queues', draft: true },
      },
      { nodeId: 'A', patch: { themeId: 'T9' } },
      { nodeId: 'S1', patch: { seen: 'Trust issues' } },
    ]);
    expect(failed).toEqual([opSignature(ops[4]!)]);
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
