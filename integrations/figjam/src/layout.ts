/**
 * The FigJam plugin's plan, kept free of the Figma API so it can be tested.
 *
 * Resigna decides what is on the board and what each sticky says. People
 * decide where things sit: a sticky that is already on the board keeps its
 * place, and only new ones are laid out. A sticky someone deleted stays
 * deleted until they choose "Place everything again".
 */

export type CardKind = 'theme' | 'observation' | 'evidence';

export interface BoardTheme {
  id: string;
  name: string;
  description: string | null;
}

export interface BoardObservation {
  id: string;
  content: string;
  kind: string | null;
  themeIds: string[];
  quoteIds: string[];
}

export interface BoardQuote {
  id: string;
  content: string;
  participant: string | null;
  sourceId: string | null;
  sourceTitle: string | null;
}

/** GET /api/v1/projects/:id/board */
export interface Board {
  cursor: number;
  themes: BoardTheme[];
  observations: BoardObservation[];
  quotes: BoardQuote[];
}

/** Stored on every node the plugin makes (pluginData "resigna"). */
export interface CardTag {
  kind: CardKind;
  itemId: string;
  /** The theme section the card belongs to; null = "Not in a theme yet". */
  themeId: string | null;
}

/** A Resigna node as it is on the board now. Sticky positions are inside their section. */
export interface ExistingCard extends CardTag {
  nodeId: string;
  text: string;
  /** The section node the sticky sits in, if any. */
  sectionNodeId: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DesiredCard extends CardTag {
  key: string;
  text: string;
  /** The Resigna page the sticky links to (a path, joined to the server by the caller). */
  linkPath: string | null;
  /** For a quote, the observation it sits under. */
  ownerKey: string | null;
}

export interface CardToCreate extends DesiredCard {
  /** For a section: on the page. For a sticky: inside its section. */
  x: number;
  y: number;
  /** Sections only. */
  width?: number;
  height?: number;
}

export interface SectionSize {
  sectionKey: string;
  width: number;
  height: number;
}

export interface Plan {
  create: CardToCreate[];
  update: { nodeId: string; key: string; text: string }[];
  remove: string[];
  /** Copies of a Resigna sticky: their tag is taken off, so they become plain stickies. */
  untag: string[];
  /** Sections that must grow to fit what was added. */
  grow: SectionSize[];
}

export const STICKY = 240;
export const GAP = 40;
export const PAD = 80;
export const HEADER = 120;
export const COLUMNS = 4;
export const SECTIONS_PER_ROW = 3;
export const SECTION_GAP = 200;
export const MAX_TEXT = 1500;
const NO_THEME = '';

export const NOT_IN_A_THEME = 'Not in a theme yet';

export function cardKey(tag: CardTag): string {
  return `${tag.kind}:${tag.itemId}:${tag.themeId ?? NO_THEME}`;
}

function sectionKey(themeId: string | null): string {
  return themeId === null ? `theme:none:` : cardKey({ kind: 'theme', itemId: themeId, themeId });
}

export function clip(text: string, max = MAX_TEXT): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function quoteText(q: BoardQuote): string {
  const who = [q.participant, q.sourceTitle].filter(Boolean).join(' · ');
  return `“${clip(q.content, MAX_TEXT - 80)}”${who ? `\n— ${who}` : ''}`;
}

/** Everything that should be on the board, in reading order. */
export function desiredCards(board: Board, projectId: string): DesiredCard[] {
  const out: DesiredCard[] = [];
  const quotes = new Map(board.quotes.map((q) => [q.id, q]));
  const themeIds = new Set(board.themes.map((t) => t.id));
  const sections: (string | null)[] = board.themes.map((t) => t.id);
  if (board.observations.some((o) => !o.themeIds.some((id) => themeIds.has(id)))) {
    sections.push(null);
  }
  const themes = new Map(board.themes.map((t) => [t.id, t]));
  const themesTab = `/projects/${projectId}?tab=themes`;
  const observationsTab = `/projects/${projectId}?tab=observations`;

  for (const themeId of sections) {
    const theme = themeId ? themes.get(themeId) : null;
    if (themeId === null) {
      out.push({
        kind: 'theme',
        itemId: 'none',
        themeId: null,
        key: sectionKey(null),
        text: NOT_IN_A_THEME,
        linkPath: observationsTab,
        ownerKey: null,
      });
    } else {
      out.push({
        kind: 'theme',
        itemId: themeId,
        themeId,
        key: sectionKey(themeId),
        text: clip(theme?.name ?? 'Theme', 200),
        linkPath: themesTab,
        ownerKey: null,
      });
    }
    const placedQuotes = new Set<string>();
    for (const o of board.observations) {
      const inSection =
        themeId === null
          ? !o.themeIds.some((id) => themeIds.has(id))
          : o.themeIds.includes(themeId);
      if (!inSection) continue;
      const obsKey = cardKey({ kind: 'observation', itemId: o.id, themeId });
      out.push({
        kind: 'observation',
        itemId: o.id,
        themeId,
        key: obsKey,
        text: clip(o.content),
        linkPath: observationsTab,
        ownerKey: null,
      });
      for (const quoteId of o.quoteIds) {
        const q = quotes.get(quoteId);
        if (!q || placedQuotes.has(quoteId)) continue;
        placedQuotes.add(quoteId);
        out.push({
          kind: 'evidence',
          itemId: quoteId,
          themeId,
          key: cardKey({ kind: 'evidence', itemId: quoteId, themeId }),
          text: quoteText(q),
          linkPath: q.sourceId
            ? `/projects/${projectId}/sources/${q.sourceId}?evidence=${quoteId}`
            : null,
          ownerKey: obsKey,
        });
      }
    }
  }
  return out;
}

/**
 * Copies of a Resigna sticky carry the same tag. The first one (by node id
 * order as Figma returns them) keeps it; the rest become plain stickies.
 */
export function splitCopies(existing: ExistingCard[]): {
  cards: Map<string, ExistingCard>;
  untag: string[];
} {
  const cards = new Map<string, ExistingCard>();
  const untag: string[] = [];
  for (const card of existing) {
    const key = cardKey(card);
    if (cards.has(key)) untag.push(card.nodeId);
    else cards.set(key, card);
  }
  return { cards, untag };
}

/** Lays cells out in COLUMNS columns, each cell going under the shortest column. */
function stack(
  cells: DesiredCard[][],
  top: number,
  heightOf: (key: string) => number,
): { placed: { card: DesiredCard; x: number; y: number }[]; bottom: number } {
  const heights = Array.from({ length: COLUMNS }, () => top);
  const placed: { card: DesiredCard; x: number; y: number }[] = [];
  for (const cell of cells) {
    let column = 0;
    for (let i = 1; i < COLUMNS; i++) if (heights[i]! < heights[column]!) column = i;
    let y = heights[column]!;
    const x = PAD + column * (STICKY + GAP);
    for (const card of cell) {
      placed.push({ card, x, y });
      y += Math.max(heightOf(card.key), STICKY) + GAP / 2;
    }
    heights[column] = y + GAP / 2;
  }
  return { placed, bottom: Math.max(top, ...heights) };
}

/**
 * What to change so the board shows `desired`.
 *
 * @param placedBefore keyHash() of every key this page has shown before; one missing from the
 *   board now was deleted by someone, so it is not put back.
 * @param origin where the first new section goes when the page has none.
 * @param heights measured heights of new stickies, keyed by card key; run once
 *   without, make the stickies, then run again with their heights.
 */
export function planBoard(
  desired: DesiredCard[],
  existing: ExistingCard[],
  placedBefore: ReadonlySet<string>,
  origin: { x: number; y: number },
  /** Heights of stickies already made for new cards (long text makes a sticky taller). */
  heights: ReadonlyMap<string, number> = new Map(),
): Plan {
  const heightOf = (key: string) => heights.get(key) ?? STICKY;
  const { cards, untag } = splitCopies(existing);
  const wanted = new Map(desired.map((d) => [d.key, d]));

  const remove: string[] = [];
  for (const [key, card] of cards) if (!wanted.has(key)) remove.push(card.nodeId);

  const update: Plan['update'] = [];
  for (const d of desired) {
    const card = cards.get(d.key);
    if (card && card.text !== d.text)
      update.push({ nodeId: card.nodeId, key: d.key, text: d.text });
  }

  // New cards, grouped by section, as cells (an observation with its new quotes).
  const seen = (key: string) => placedBefore.has(keyHash(key));
  const missing = (d: DesiredCard) => !cards.has(d.key) && !seen(d.key);
  const bySection = new Map<string, DesiredCard[][]>();
  const sectionOrder: string[] = [];
  const sectionOf = new Map<string, DesiredCard>();
  for (const d of desired) {
    if (d.kind === 'theme') {
      sectionOrder.push(d.key);
      sectionOf.set(d.key, d);
      bySection.set(d.key, []);
      continue;
    }
    if (!missing(d)) continue;
    const sKey = sectionKey(d.themeId);
    const cells = bySection.get(sKey)!;
    const last = cells[cells.length - 1];
    if (d.kind === 'evidence' && last && last[0]!.key === d.ownerKey) last.push(d);
    else cells.push([d]);
  }

  const create: CardToCreate[] = [];
  const grow: SectionSize[] = [];

  // Existing sections and where their stickies end.
  const sectionBottom = new Map<string, number>();
  const sectionRight = new Map<string, number>();
  for (const card of cards.values()) {
    if (card.kind === 'theme') continue;
    const sKey = sectionKey(card.themeId);
    const section = cards.get(sKey);
    if (!section || card.sectionNodeId !== section.nodeId) continue;
    sectionBottom.set(sKey, Math.max(sectionBottom.get(sKey) ?? 0, card.y + card.height));
    sectionRight.set(sKey, Math.max(sectionRight.get(sKey) ?? 0, card.x + card.width));
  }

  // Where new sections start: below everything already placed, or at the origin.
  const existingSections = [...cards.values()].filter((c) => c.kind === 'theme');
  let rowTop = existingSections.length
    ? Math.max(...existingSections.map((s) => s.y + s.height)) + SECTION_GAP
    : origin.y;
  const left = existingSections.length ? Math.min(...existingSections.map((s) => s.x)) : origin.x;
  let rowX = left;
  let rowHeight = 0;
  let inRow = 0;

  for (const sKey of sectionOrder) {
    const cells = bySection.get(sKey)!;
    const section = cards.get(sKey);
    const d = sectionOf.get(sKey)!;

    if (section) {
      if (cells.length === 0) continue;
      const top = Math.max(HEADER, (sectionBottom.get(sKey) ?? 0) + GAP);
      const { placed, bottom } = stack(cells, top, heightOf);
      for (const p of placed) create.push({ ...p.card, x: p.x, y: p.y });
      const width = Math.max(
        section.width,
        PAD * 2 + COLUMNS * STICKY + (COLUMNS - 1) * GAP,
        (sectionRight.get(sKey) ?? 0) + PAD,
      );
      const height = Math.max(section.height, bottom + PAD - GAP / 2);
      if (width !== section.width || height !== section.height) {
        grow.push({ sectionKey: sKey, width, height });
      }
      continue;
    }

    // The section is new, or was deleted by someone (then its cards go too).
    if (seen(sKey)) continue;
    const { placed, bottom } = stack(cells, HEADER, heightOf);
    const width = PAD * 2 + COLUMNS * STICKY + (COLUMNS - 1) * GAP;
    const height = Math.max(bottom + PAD - GAP / 2, HEADER + STICKY + PAD);
    if (inRow === SECTIONS_PER_ROW) {
      rowTop += rowHeight + SECTION_GAP;
      rowX = left;
      rowHeight = 0;
      inRow = 0;
    }
    create.push({ ...d, x: rowX, y: rowTop, width, height });
    for (const p of placed) create.push({ ...p.card, x: p.x, y: p.y });
    rowX += width + SECTION_GAP;
    rowHeight = Math.max(rowHeight, height);
    inRow++;
  }

  // A sticky whose section was deleted by someone is not placed loose on the page.
  const orphanSections = new Set(sectionOrder.filter((k) => !cards.has(k) && seen(k)));
  return {
    create: create.filter((c) => c.kind === 'theme' || !orphanSections.has(sectionKey(c.themeId))),
    update,
    remove,
    untag,
    grow,
  };
}

export { sectionKey };

/** A short, stable fingerprint of a key, for remembering what was placed (FNV-1a). */
export function keyHash(key: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** The layout Resigna stores (PUT …/canvases/:id/nodes). Sections are not cards. */
export function syncPayload(existing: ExistingCard[]) {
  const { cards } = splitCopies(existing);
  return [...cards.values()]
    .filter((c) => c.kind !== 'theme' || c.itemId !== 'none')
    .map((c) => ({
      externalNodeId: c.nodeId,
      type: c.kind,
      itemId: c.itemId,
      themeId: c.kind === 'theme' ? null : c.themeId,
      x: Math.round(c.x),
      y: Math.round(c.y),
      width: Math.round(c.width),
      height: Math.round(c.height),
    }));
}
