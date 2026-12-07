import { describe, expect, it } from 'vitest';
import {
  addBlock,
  blocksAreValid,
  draftDiffers,
  hasNewerVersion,
  moveBlock,
  removeBlock,
  supportLine,
  usedRefs,
  visitorHash,
} from './findings.domain';
import type { FindingsBlock, RenderedBlock } from '../types/findings.types';

const a: FindingsBlock = { id: 'a', kind: 'heading', text: 'A' };
const b: FindingsBlock = { id: 'b', kind: 'insight', ref: 'i1' };
const c: FindingsBlock = { id: 'c', kind: 'text', text: 'C' };

describe('blocks', () => {
  it('moves a block and stops at the ends', () => {
    expect(moveBlock([a, b, c], 'c', -1).map((x) => x.id)).toEqual(['a', 'c', 'b']);
    expect(moveBlock([a, b, c], 'a', -1).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(moveBlock([a, b, c], 'c', 1).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('adds up to the limit and removes by id', () => {
    expect(addBlock([a], b)).toHaveLength(2);
    const full = Array.from({ length: 100 }, (_, i) => ({
      id: String(i),
      kind: 'text' as const,
      text: 'x',
    }));
    expect(addBlock(full, a)).toHaveLength(100);
    expect(removeBlock([a, b], 'a')).toEqual([b]);
  });

  it('knows which items are already used', () => {
    expect(usedRefs([a, b], 'insight').has('i1')).toBe(true);
    expect(usedRefs([a, b], 'decision').size).toBe(0);
  });

  it('only accepts blocks with text or a reference', () => {
    expect(blocksAreValid([a, b, c])).toBe(true);
    expect(blocksAreValid([{ id: 'x', kind: 'text', text: '  ' }])).toBe(false);
    expect(blocksAreValid([{ id: 'y', kind: 'insight' }])).toBe(false);
  });
});

describe('support line', () => {
  it('reads "7 of 12 sources"', () => {
    expect(
      supportLine({ quotes: 9, sources: 7, totalSources: 12, contradicting: 0, items: [] }),
    ).toBe('7 of 12 sources · 9 quotes');
    expect(
      supportLine({ quotes: 1, sources: 1, totalSources: 1, contradicting: 0, items: [] }),
    ).toBe('1 of 1 sources · 1 quote');
    expect(
      supportLine({ quotes: 0, sources: 0, totalSources: 4, contradicting: 0, items: [] }),
    ).toBe('No quotes to show');
  });
});

describe('newer version and unpublished changes', () => {
  const block = (updatedAt: string): RenderedBlock => ({
    id: 'x',
    kind: 'text',
    text: 't',
    updatedAt,
  });
  it('flags an item edited after publishing', () => {
    expect(hasNewerVersion(block('2026-12-06T00:00:00Z'), '2026-12-05T00:00:00Z')).toBe(true);
    expect(hasNewerVersion(block('2026-12-04T00:00:00Z'), '2026-12-05T00:00:00Z')).toBe(false);
    expect(hasNewerVersion(block('2026-12-06T00:00:00Z'), null)).toBe(false);
  });

  it('compares the draft to the published copy', () => {
    const draft = { title: 'T', intro: null, blocks: [a] };
    expect(draftDiffers(draft, null)).toBe(false);
    expect(draftDiffers(draft, { title: 'T', intro: null, blocks: [a] })).toBe(false);
    expect(draftDiffers(draft, { title: 'T2', intro: null, blocks: [a] })).toBe(true);
    expect(
      draftDiffers({ ...draft, blocks: [a, c] }, { title: 'T', intro: null, blocks: [a] }),
    ).toBe(true);
  });
});

describe('visitorHash', () => {
  it('is stable for a day and differs across days and people', async () => {
    const base = { secret: 's', day: '2026-12-07', ip: '1.1.1.1', agent: 'x' };
    expect(await visitorHash(base)).toBe(await visitorHash(base));
    expect(await visitorHash(base)).not.toBe(await visitorHash({ ...base, day: '2026-12-08' }));
    expect(await visitorHash(base)).not.toBe(await visitorHash({ ...base, ip: '2.2.2.2' }));
    expect((await visitorHash(base)).length).toBe(64);
  });
});
