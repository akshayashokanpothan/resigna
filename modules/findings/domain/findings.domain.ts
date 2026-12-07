import type {
  BlockKind,
  FindingsBlock,
  FindingsSupport,
  RenderedBlock,
} from '../types/findings.types';

export const BLOCK_LABELS: Record<BlockKind, string> = {
  heading: 'Heading',
  text: 'Text',
  insight: 'Insight',
  opportunity: 'Opportunity',
  decision: 'Decision',
  artifact: 'Artifact',
};

export const MAX_BLOCKS = 100;

export function newBlockId(): string {
  return crypto.randomUUID();
}

export function addBlock(blocks: FindingsBlock[], block: FindingsBlock): FindingsBlock[] {
  if (blocks.length >= MAX_BLOCKS) return blocks;
  return [...blocks, block];
}

export function removeBlock(blocks: FindingsBlock[], id: string): FindingsBlock[] {
  return blocks.filter((b) => b.id !== id);
}

/** Moves a block one place up (-1) or down (+1); no change at the ends. */
export function moveBlock(blocks: FindingsBlock[], id: string, by: -1 | 1): FindingsBlock[] {
  const from = blocks.findIndex((b) => b.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= blocks.length) return blocks;
  const next = [...blocks];
  const [moved] = next.splice(from, 1);
  if (!moved) return blocks;
  next.splice(to, 0, moved);
  return next;
}

export function updateBlockText(
  blocks: FindingsBlock[],
  id: string,
  text: string,
): FindingsBlock[] {
  return blocks.map((b) => (b.id === id ? { ...b, text } : b));
}

/** Ids of the items a page already uses, per kind, so a picker can hide them. */
export function usedRefs(blocks: FindingsBlock[], kind: BlockKind): Set<string> {
  return new Set(blocks.filter((b) => b.kind === kind && b.ref).map((b) => b.ref as string));
}

/** A block can only be saved when text blocks have text and linked blocks a reference. */
export function blocksAreValid(blocks: FindingsBlock[]): boolean {
  return blocks.every((b) =>
    b.kind === 'heading' || b.kind === 'text'
      ? (b.text ?? '').trim().length > 0 && (b.text ?? '').length <= 5000
      : !!b.ref,
  );
}

/** "7 of 12 sources" for an insight block. */
export function supportLine(s: FindingsSupport): string {
  if (s.quotes === 0) return 'No quotes to show';
  const quotes = s.quotes === 1 ? '1 quote' : `${s.quotes} quotes`;
  return `${s.sources} of ${Math.max(s.totalSources, s.sources)} sources · ${quotes}`;
}

/** The author's nudge: the item behind a block changed after the page went live. */
export function hasNewerVersion(block: RenderedBlock, publishedAt: string | null): boolean {
  if (!publishedAt || !block.updatedAt) return false;
  return new Date(block.updatedAt).getTime() > new Date(publishedAt).getTime();
}

/** True when the draft (title, intro, blocks) differs from what was published. */
export function draftDiffers(
  draft: { title: string; intro: string | null; blocks: FindingsBlock[] },
  published: { title?: string; intro?: string | null; blocks?: FindingsBlock[] } | null,
): boolean {
  if (!published) return false;
  const norm = (b: FindingsBlock) => [b.id, b.kind, b.text ?? null, b.ref ?? null];
  return (
    draft.title !== (published.title ?? '') ||
    (draft.intro ?? '') !== (published.intro ?? '') ||
    JSON.stringify(draft.blocks.map(norm)) !== JSON.stringify((published.blocks ?? []).map(norm))
  );
}

/** The page address a reader opens. */
export function publicPath(token: string): string {
  return `/f/${token}`;
}

/** A visitor hash that changes every day and cannot be traced back (no IP stored). */
export async function visitorHash(parts: {
  secret: string;
  day: string;
  ip: string;
  agent: string;
}): Promise<string> {
  const data = new TextEncoder().encode(`${parts.secret}|${parts.day}|${parts.ip}|${parts.agent}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
