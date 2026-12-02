/**
 * The FigJam plugin's plan, kept free of the Figma API so it can be tested.
 *
 * Resigna decides what is on the board and what each sticky says. People
 * decide where things sit: a sticky that is already on the board keeps its
 * place, and only new ones are laid out. A sticky someone deleted stays
 * deleted until they choose "Place everything again".
 *
 * What people do on the board comes back too (7c, detectChanges): moving a
 * sticky to another section, renaming a section, and new sections and
 * stickies, which wait in Resigna as suggestions. Evidence never changes from
 * the board, and words of an accepted observation are put back.
 */

export type CardKind = 'theme' | 'observation' | 'evidence';

/** "suggested": made on a board, waiting for review in Resigna. */
export type BoardStatus = 'accepted' | 'suggested';

export interface BoardTheme {
  id: string;
  status?: BoardStatus;
  name: string;
  description: string | null;
}

export interface BoardObservation {
  id: string;
  status?: BoardStatus;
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
  /** The words Resigna last had for it; a difference is a change made on the board. */
  seen?: string;
  /** Made on a board and not reviewed yet: its words may still be edited here. */
  draft?: boolean;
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
  draft: boolean;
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
  /** Copies of a Resigna section: their tag is taken off. (Sticky copies: detectChanges.) */
  untag: string[];
  /** Kept cards whose remembered words or review state changed. */
  retag: { nodeId: string; seen: string; draft: boolean }[];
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
        draft: false,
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
        draft: theme?.status === 'suggested',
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
        draft: o.status === 'suggested',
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
          draft: false,
        });
      }
    }
  }
  return out;
}

/**
 * Copies of a Resigna card carry the same tag. One keeps it: for a sticky, the
 * one still in its own section, else the first (in the order Figma returns
 * them). `untag` lists copies of sections; sticky copies are left to
 * detectChanges, which may turn an Alt-drag copy into a move.
 */
export function splitCopies(existing: ExistingCard[]): {
  cards: Map<string, ExistingCard>;
  untag: string[];
  copies: ExistingCard[];
} {
  const cards = new Map<string, ExistingCard>();
  const untag: string[] = [];
  const copies: ExistingCard[] = [];
  for (const card of existing) {
    if (card.kind !== 'theme') continue;
    const key = cardKey(card);
    if (cards.has(key)) untag.push(card.nodeId);
    else cards.set(key, card);
  }
  const home = (c: ExistingCard) => cards.get(sectionKey(c.themeId))?.nodeId;
  const stickies = existing.filter((c) => c.kind !== 'theme');
  const atHome = stickies.filter((c) => c.sectionNodeId !== null && c.sectionNodeId === home(c));
  const elsewhere = stickies.filter((c) => !atHome.includes(c));
  for (const card of [...atHome, ...elsewhere]) {
    const key = cardKey(card);
    if (cards.has(key)) copies.push(card);
    else cards.set(key, card);
  }
  return { cards, untag, copies };
}

/** Same words, ignoring spacing (stickies keep line breaks; Resigna shows one line). */
function sameText(kind: CardKind, a: string, b: string): boolean {
  return kind === 'evidence' ? a === b : clip(a) === clip(b);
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
  const retag: Plan['retag'] = [];
  for (const d of desired) {
    const card = cards.get(d.key);
    if (!card) continue;
    let seen = d.text;
    if (!sameText(d.kind, card.text, d.text)) {
      // A section renamed, or a waiting sticky edited, on the board and not yet sent:
      // the board's words win and go to Resigna next. Anything else is put back.
      const editedHere =
        card.seen !== undefined &&
        !sameText(d.kind, card.text, card.seen) &&
        ((d.kind === 'theme' && d.itemId !== 'none') || (d.kind === 'observation' && d.draft));
      if (editedHere) seen = card.seen!;
      else update.push({ nodeId: card.nodeId, key: d.key, text: d.text });
    }
    if (seen !== card.seen || d.draft !== (card.draft === true)) {
      retag.push({ nodeId: card.nodeId, seen, draft: d.draft });
    }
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
    retag,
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

// ── FigJam → Resigna (7c) ─────────────────────────────────────────────────────

/** A section or sticky on the page that Resigna doesn't know yet. */
export interface LooseNode {
  nodeId: string;
  type: 'section' | 'sticky';
  /** A section's name, a sticky's words. */
  text: string;
  /** The section a sticky sits in, if any. */
  sectionNodeId: string | null;
}

/** One change made on the board (POST …/canvases/:id/apply). */
export type BoardOp =
  | { op: 'rename_theme'; nodeId: string; themeId: string; name: string }
  | {
      op: 'move';
      nodeId: string;
      observationId: string;
      from: string | null;
      /** The theme now; null = "Not in a theme yet". */
      to: string | null;
      /** A section made in this same batch. */
      toNodeId?: string;
      /** Alt-drag copy: also stays where it was. */
      keep?: boolean;
    }
  | { op: 'create_theme'; nodeId: string; name: string }
  | {
      op: 'create_observation';
      nodeId: string;
      content: string;
      themeId: string | null;
      themeNodeId?: string;
    }
  | { op: 'edit_observation'; nodeId: string; observationId: string; content: string };

export interface ApplyResult {
  nodeId: string | null;
  op: string | null;
  applied: boolean;
  id: string | null;
}

/** A section FigJam named for you: wait until the person names it. */
const DEFAULT_SECTION = /^section(\s+\d+)?$/i;
const MAX_CONTENT = 2000;

export function opSignature(op: BoardOp): string {
  return JSON.stringify(op);
}

/**
 * What people changed on the board since Resigna last saw it.
 *
 * @param skip opSignature() of changes Resigna already turned down; not sent again.
 * @returns the changes, in an order the server can apply them in, and the
 *   copies of Resigna stickies to turn into plain stickies.
 */
export function detectChanges(
  existing: ExistingCard[],
  loose: LooseNode[],
  skip: ReadonlySet<string> = new Set(),
): { ops: BoardOp[]; ignore: string[] } {
  const { cards, untag, copies } = splitCopies(existing);
  const ignore = [...untag];
  const creates: BoardOp[] = [];
  const renames: BoardOp[] = [];
  const moves: BoardOp[] = [];
  const stickies: BoardOp[] = [];
  const edits: BoardOp[] = [];

  // Sections: tagged ones by theme, and new ones the person named.
  const sectionTheme = new Map<string, string | null>();
  for (const c of cards.values()) {
    if (c.kind !== 'theme') continue;
    const themeId = c.itemId === 'none' ? null : c.itemId;
    sectionTheme.set(c.nodeId, themeId);
    if (themeId === null || c.seen === undefined) continue;
    const name = clip(c.text, 200);
    if (name && name !== clip(c.seen, 200)) {
      renames.push({ op: 'rename_theme', nodeId: c.nodeId, themeId, name });
    }
  }
  const newSections = new Set<string>();
  for (const l of loose) {
    if (l.type !== 'section') continue;
    const name = clip(l.text, 200);
    if (!name || DEFAULT_SECTION.test(name)) continue;
    newSections.add(l.nodeId);
    creates.push({ op: 'create_theme', nodeId: l.nodeId, name });
  }

  /** A known section: its theme (null = no theme), or a new section made in this batch. */
  type Where = { themeId: string | null; nodeId: string | null };
  const where = (sectionNodeId: string | null): Where | null => {
    if (!sectionNodeId) return null;
    if (sectionTheme.has(sectionNodeId))
      return { themeId: sectionTheme.get(sectionNodeId)!, nodeId: null };
    if (newSections.has(sectionNodeId)) return { themeId: null, nodeId: sectionNodeId };
    return null;
  };
  const homeOf = (c: ExistingCard) => cards.get(sectionKey(c.themeId))?.nodeId ?? null;

  // Where each observation sits on the board now (by theme), to spot a copy into a section it is in.
  const themesOf = new Map<string, Set<string | null>>();
  for (const c of cards.values()) {
    if (c.kind !== 'observation') continue;
    const set = themesOf.get(c.itemId) ?? new Set();
    set.add(c.themeId);
    themesOf.set(c.itemId, set);
  }

  for (const c of cards.values()) {
    if (c.kind !== 'observation') continue;
    if (c.draft && c.seen !== undefined) {
      const content = c.text.trim().slice(0, MAX_CONTENT);
      if (clip(content) && clip(content) !== clip(c.seen)) {
        edits.push({ op: 'edit_observation', nodeId: c.nodeId, observationId: c.itemId, content });
      }
    }
    if (c.sectionNodeId === homeOf(c)) continue;
    const to = where(c.sectionNodeId);
    if (!to) continue; // on the page, or in a section Resigna doesn't know: only the layout changed
    if (to.nodeId) {
      moves.push({
        op: 'move',
        nodeId: c.nodeId,
        observationId: c.itemId,
        from: c.themeId,
        to: null,
        toNodeId: to.nodeId,
      });
    } else if (to.themeId !== c.themeId) {
      moves.push({
        op: 'move',
        nodeId: c.nodeId,
        observationId: c.itemId,
        from: c.themeId,
        to: to.themeId,
      });
    }
  }

  for (const c of copies) {
    const to = c.kind === 'observation' ? where(c.sectionNodeId) : null;
    const inThemes = themesOf.get(c.itemId) ?? new Set<string | null>();
    if (to?.nodeId) {
      moves.push({
        op: 'move',
        nodeId: c.nodeId,
        observationId: c.itemId,
        from: c.themeId,
        to: null,
        toNodeId: to.nodeId,
        keep: true,
      });
    } else if (to && to.themeId !== null && !inThemes.has(to.themeId)) {
      inThemes.add(to.themeId);
      themesOf.set(c.itemId, inThemes);
      moves.push({
        op: 'move',
        nodeId: c.nodeId,
        observationId: c.itemId,
        from: c.themeId,
        to: to.themeId,
        keep: true,
      });
    } else {
      ignore.push(c.nodeId);
    }
  }

  for (const l of loose) {
    if (l.type !== 'sticky') continue;
    const content = l.text.trim().slice(0, MAX_CONTENT);
    const to = where(l.sectionNodeId);
    if (!clip(content) || !to) continue;
    stickies.push(
      to.nodeId
        ? {
            op: 'create_observation',
            nodeId: l.nodeId,
            content,
            themeId: null,
            themeNodeId: to.nodeId,
          }
        : { op: 'create_observation', nodeId: l.nodeId, content, themeId: to.themeId },
    );
  }

  const ops = [...creates, ...renames, ...moves, ...stickies, ...edits].filter(
    (op) => !skip.has(opSignature(op)),
  );
  return { ops, ignore };
}

/**
 * How the board's tags change once Resigna has applied `ops`: new items get
 * their ids, moved stickies their new section. Changes Resigna turned down are
 * returned as `failed` (opSignature) so they aren't sent again.
 */
export function tagsAfterApply(
  ops: BoardOp[],
  results: ApplyResult[],
): { tags: { nodeId: string; patch: Partial<CardTag> }[]; failed: string[] } {
  const tags: { nodeId: string; patch: Partial<CardTag> }[] = [];
  const failed: string[] = [];
  const made = new Map<string, string>();
  ops.forEach((op, i) => {
    const r = results[i];
    if (!r || !r.applied) {
      failed.push(opSignature(op));
      return;
    }
    switch (op.op) {
      case 'create_theme':
        if (!r.id) return;
        made.set(op.nodeId, r.id);
        tags.push({
          nodeId: op.nodeId,
          patch: { kind: 'theme', itemId: r.id, themeId: r.id, seen: op.name, draft: true },
        });
        return;
      case 'rename_theme':
        tags.push({ nodeId: op.nodeId, patch: { seen: op.name } });
        return;
      case 'move': {
        const to = op.toNodeId ? (made.get(op.toNodeId) ?? null) : op.to;
        tags.push({ nodeId: op.nodeId, patch: { themeId: to } });
        return;
      }
      case 'create_observation': {
        if (!r.id) return;
        const themeId = op.themeNodeId ? (made.get(op.themeNodeId) ?? null) : op.themeId;
        tags.push({
          nodeId: op.nodeId,
          patch: { kind: 'observation', itemId: r.id, themeId, seen: op.content, draft: true },
        });
        return;
      }
      case 'edit_observation':
        tags.push({ nodeId: op.nodeId, patch: { seen: op.content } });
        return;
    }
  });
  return { tags, failed };
}
