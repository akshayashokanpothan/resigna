import { describe, expect, it } from 'vitest';
import {
  isDefaultFrameName,
  miroBoards,
  miroItems,
  miroText,
  planMiroImport,
  summarizeMiroImport,
  type KnownNode,
  type MiroItem,
} from './miro';

const item = (over: Partial<MiroItem> & Pick<MiroItem, 'id' | 'type' | 'text'>): MiroItem => ({
  parentId: null,
  x: 0,
  y: 0,
  width: null,
  height: null,
  ...over,
});

describe('miroText', () => {
  it('turns Miro rich text into plain words', () => {
    expect(
      miroText('<p>Waits <strong>too</strong> long</p><p>at&nbsp;the desk &amp; queue</p>'),
    ).toBe('Waits too long\nat the desk & queue');
    expect(miroText('Line<br/>two &#8217;s &lt;ok&gt;')).toBe('Line\ntwo ’s <ok>');
    expect(miroText(null)).toBe('');
  });
});

describe('reading Miro answers', () => {
  it('reads boards and items, skipping what it cannot use', () => {
    expect(
      miroBoards({
        data: [{ id: 'b1', name: 'Research wall', modifiedAt: 'x' }, { name: 'no id' }],
      }),
    ).toEqual([{ id: 'b1', name: 'Research wall', modifiedAt: 'x' }]);
    const items = miroItems({
      data: [
        { id: 'f1', type: 'frame', data: { title: ' Waiting ' }, position: { x: 1, y: 2 } },
        {
          id: 's1',
          type: 'sticky_note',
          data: { content: '<p>Too long</p>' },
          parent: { id: 'f1' },
          geometry: { width: 200, height: 220 },
        },
        { id: 'c1', type: 'card', data: {} },
      ],
    });
    expect(items).toEqual([
      {
        id: 'f1',
        type: 'frame',
        text: 'Waiting',
        parentId: null,
        x: 1,
        y: 2,
        width: null,
        height: null,
      },
      {
        id: 's1',
        type: 'sticky_note',
        text: 'Too long',
        parentId: 'f1',
        x: 0,
        y: 0,
        width: 200,
        height: 220,
      },
    ]);
  });

  it('knows the frame names Miro makes up', () => {
    expect(isDefaultFrameName('Frame 3')).toBe(true);
    expect(isDefaultFrameName('frame')).toBe(true);
    expect(isDefaultFrameName('Frame of mind')).toBe(false);
  });
});

describe('planMiroImport', () => {
  const board = [
    item({ id: 'f1', type: 'frame', text: 'Waiting times' }),
    item({ id: 'f2', type: 'frame', text: 'Frame 2' }),
    item({ id: 's1', type: 'sticky_note', text: 'Queues at the desk', parentId: 'f1' }),
    item({ id: 's2', type: 'sticky_note', text: 'Loose idea', parentId: 'f2' }),
    item({ id: 's3', type: 'sticky_note', text: '' }),
  ];

  it('makes named frames themes and stickies observations in them, the first time', () => {
    const plan = planMiroImport(board, []);
    expect(plan.themeOps).toEqual([{ op: 'create_theme', nodeId: 'f1', name: 'Waiting times' }]);
    expect(plan.observationOps).toEqual([
      { op: 'create_observation', nodeId: 's1', content: 'Queues at the desk', parentNodeId: 'f1' },
      // An unnamed frame isn't a theme, so its sticky has none.
      { op: 'create_observation', nodeId: 's2', content: 'Loose idea', parentNodeId: null },
    ]);
  });

  it('adds only what is new, and follows the board while items still wait for review', () => {
    const known: KnownNode[] = [
      {
        externalNodeId: 'f1',
        type: 'theme',
        itemId: 't1',
        parentThemeId: null,
        pending: true,
        text: 'Waiting',
      },
      {
        externalNodeId: 's1',
        type: 'observation',
        itemId: 'o1',
        parentThemeId: 't1',
        pending: true,
        text: 'Queues',
      },
      {
        externalNodeId: 's2',
        type: 'observation',
        itemId: 'o2',
        parentThemeId: null,
        pending: false,
        text: 'Old words',
      },
    ];
    const plan = planMiroImport(board, known);
    expect(plan.themeOps).toEqual([
      { op: 'rename_theme', nodeId: 'f1', themeId: 't1', name: 'Waiting times' },
    ]);
    // s2 was accepted, so its words now belong to Resigna; s3 is empty.
    expect(plan.observationOps).toEqual([
      {
        op: 'edit_observation',
        nodeId: 's1',
        observationId: 'o1',
        content: 'Queues at the desk',
        parentNodeId: 'f1',
      },
    ]);
  });

  it('leaves accepted themes alone', () => {
    const known: KnownNode[] = [
      {
        externalNodeId: 'f1',
        type: 'theme',
        itemId: 't1',
        parentThemeId: null,
        pending: false,
        text: 'Waits',
      },
    ];
    expect(planMiroImport(board, known).themeOps).toEqual([]);
  });
});

describe('summarizeMiroImport', () => {
  it('says what came in', () => {
    expect(
      summarizeMiroImport({
        boardName: 'Wall',
        themes: 1,
        observations: 3,
        updated: 0,
        skipped: 0,
      }),
    ).toBe('1 theme and 3 observations from “Wall” wait for review.');
    expect(
      summarizeMiroImport({
        boardName: 'Wall',
        themes: 0,
        observations: 0,
        updated: 2,
        skipped: 0,
      }),
    ).toBe('2 suggestions updated.');
    expect(
      summarizeMiroImport({
        boardName: 'Wall',
        themes: 0,
        observations: 0,
        updated: 0,
        skipped: 0,
      }),
    ).toBe('Nothing new on “Wall”.');
  });
});
