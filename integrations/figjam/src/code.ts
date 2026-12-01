/// <reference types="@figma/plugin-typings" />
/**
 * The plugin's main thread: it reads and changes the board. The panel
 * (ui.ts) talks to Resigna and sends the board here to place.
 */
import {
  cardKey,
  desiredCards,
  keyHash,
  planBoard,
  syncPayload,
  type CardKind,
  type CardTag,
  type ExistingCard,
} from './layout';
import type { PageLink, Saved, ToMain, ToUi } from './messages';

const TAG = 'resigna';
const LINK = 'resigna.link';
const PLACED = 'resigna.placed';
const FILE_ID = 'resigna.file';
const SAVED = 'resigna.saved';
const QUOTE_FILL: SolidPaint = { type: 'SOLID', color: { r: 0.82, g: 0.9, b: 1 } };
const OBSERVATION_FILL: SolidPaint = { type: 'SOLID', color: { r: 1, g: 0.89, b: 0.55 } };

figma.showUI(__html__, { width: 340, height: 420, themeColors: true });

function send(message: ToUi) {
  figma.ui.postMessage(message);
}

/** The file's key; a private id stored in the file when Figma doesn't share it. */
function fileKey(): string {
  if (figma.fileKey) return figma.fileKey;
  let id = figma.root.getPluginData(FILE_ID);
  if (!id) {
    id = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    figma.root.setPluginData(FILE_ID, id);
  }
  return id;
}

function readLink(): PageLink | null {
  const raw = figma.currentPage.getPluginData(LINK);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PageLink;
  } catch {
    return null;
  }
}

function writeLink(link: PageLink | null) {
  figma.currentPage.setPluginData(LINK, link ? JSON.stringify(link) : '');
}

function readTag(node: BaseNode): CardTag | null {
  const raw = node.getPluginData(TAG);
  if (!raw) return null;
  try {
    const tag = JSON.parse(raw) as CardTag;
    return tag.kind && tag.itemId ? tag : null;
  } catch {
    return null;
  }
}

function writeTag(node: BaseNode, tag: CardTag) {
  node.setPluginData(
    TAG,
    JSON.stringify({ kind: tag.kind, itemId: tag.itemId, themeId: tag.themeId }),
  );
}

type CardNode = SectionNode | StickyNode;

function tagged(): { node: CardNode; card: ExistingCard }[] {
  const nodes = figma.currentPage.findAllWithCriteria({
    types: ['SECTION', 'STICKY'],
    pluginData: { keys: [TAG] },
  });
  const out: { node: CardNode; card: ExistingCard }[] = [];
  for (const node of nodes) {
    const tag = readTag(node);
    if (!tag) continue;
    const parent = node.parent;
    out.push({
      node,
      card: {
        ...tag,
        nodeId: node.id,
        text: node.type === 'SECTION' ? node.name : node.text.characters,
        sectionNodeId: parent && parent.type === 'SECTION' ? parent.id : null,
        x: node.x,
        y: node.y,
        width: node.width,
        height: node.height,
      },
    });
  }
  return out;
}

async function loadFonts(sticky: StickyNode) {
  const text = sticky.text;
  const fonts =
    typeof text.fontName === 'symbol'
      ? text.getRangeAllFontNames(0, text.characters.length)
      : [text.fontName];
  await Promise.all(fonts.map((f) => figma.loadFontAsync(f)));
}

async function setStickyText(sticky: StickyNode, text: string, kind: CardKind, url: string | null) {
  await loadFonts(sticky);
  sticky.text.characters = text;
  if (kind === 'evidence' && url) {
    const at = text.lastIndexOf('\n— ');
    const start = at >= 0 ? at + 1 : 0;
    sticky.text.setRangeHyperlink(start, text.length, { type: 'URL', value: url });
  }
}

function readPlaced(): Set<string> {
  const raw = figma.currentPage.getPluginData(PLACED);
  return new Set(raw ? raw.split(' ') : []);
}

let busy = false;

async function place(message: Extract<ToMain, { type: 'place' }>) {
  const link = readLink();
  if (!link) throw new Error('This page is not linked to a Resigna project yet.');
  busy = true;
  try {
    const placed = message.again ? new Set<string>() : readPlaced();
    const desired = desiredCards(message.board, link.projectId);
    const current = tagged();
    const byId = new Map(current.map((c) => [c.node.id, c.node]));
    const center = figma.viewport.center;
    const origin = { x: Math.round(center.x - 800), y: Math.round(center.y - 400) };
    const existing = current.map((c) => c.card);
    const base = message.serverUrl.replace(/\/$/, '');

    // Make the new stickies first: long text makes a sticky taller, so measure, then lay out.
    const draft = planBoard(desired, existing, placed, origin);
    const stickies = new Map<string, StickyNode>();
    const heights = new Map<string, number>();
    for (const c of draft.create) {
      if (c.kind === 'theme') continue;
      const sticky = figma.createSticky();
      sticky.fills = [c.kind === 'evidence' ? QUOTE_FILL : OBSERVATION_FILL];
      sticky.authorVisible = false;
      await setStickyText(sticky, c.text, c.kind, c.linkPath ? base + c.linkPath : null);
      writeTag(sticky, c);
      stickies.set(c.key, sticky);
      heights.set(c.key, sticky.height);
    }
    const plan = planBoard(desired, existing, placed, origin, heights);

    for (const id of plan.untag) byId.get(id)?.setPluginData(TAG, '');

    // Stickies first, then sections; a person's own stickies in a section stay on the board.
    const removing = new Set(plan.remove);
    const doomed = plan.remove.map((id) => byId.get(id)).filter((n): n is CardNode => !!n);
    for (const node of doomed) if (node.type === 'STICKY') node.remove();
    for (const node of doomed) {
      if (node.type !== 'SECTION' || node.removed) continue;
      for (const child of [...node.children]) {
        if (removing.has(child.id)) continue;
        const x = node.x + child.x;
        const y = node.y + child.y;
        figma.currentPage.appendChild(child);
        child.x = x;
        child.y = y;
      }
      node.remove();
    }

    const wantedByKey = new Map(desired.map((d) => [d.key, d]));
    for (const u of plan.update) {
      const node = byId.get(u.nodeId);
      if (!node || node.removed) continue;
      if (node.type === 'SECTION') node.name = u.text;
      else {
        const d = wantedByKey.get(u.key);
        await setStickyText(
          node,
          u.text,
          d?.kind ?? 'observation',
          d?.linkPath ? base + d.linkPath : null,
        );
      }
    }

    // Resigna's colours: yellow observations, blue quotes (fixes boards made by older versions).
    for (const { node, card } of current) {
      if (node.type !== 'STICKY' || node.removed || card.kind === 'theme') continue;
      const want = card.kind === 'evidence' ? QUOTE_FILL : OBSERVATION_FILL;
      const fill = Array.isArray(node.fills) ? (node.fills as Paint[])[0] : undefined;
      const c = fill && fill.type === 'SOLID' ? fill.color : null;
      const same =
        c &&
        Math.abs(c.r - want.color.r) < 0.01 &&
        Math.abs(c.g - want.color.g) < 0.01 &&
        Math.abs(c.b - want.color.b) < 0.01;
      if (!same) node.fills = [want];
    }

    const sections = new Map<string, SectionNode>();
    for (const c of current) {
      if (c.node.type === 'SECTION' && !c.node.removed) sections.set(cardKey(c.card), c.node);
    }
    for (const g of plan.grow)
      sections.get(g.sectionKey)?.resizeWithoutConstraints(g.width, g.height);

    const made: SceneNode[] = [];
    for (const c of plan.create) {
      if (c.kind === 'theme') {
        const section = figma.createSection();
        section.name = c.text;
        section.x = c.x;
        section.y = c.y;
        section.resizeWithoutConstraints(c.width ?? 1200, c.height ?? 600);
        writeTag(section, c);
        sections.set(c.key, section);
        made.push(section);
        continue;
      }
      const section = sections.get(
        cardKey({ kind: 'theme', itemId: c.themeId ?? 'none', themeId: c.themeId }),
      );
      const sticky = stickies.get(c.key);
      if (!sticky) continue;
      stickies.delete(c.key);
      if (section) section.appendChild(sticky);
      sticky.x = c.x;
      sticky.y = c.y;
      if (!section) made.push(sticky);
    }

    for (const sticky of stickies.values()) sticky.remove(); // not placed after all

    // Remember everything on the board now, so a card someone deletes stays deleted.
    const after = tagged();
    for (const c of after) placed.add(keyHash(cardKey(c.card)));
    figma.currentPage.setPluginData(PLACED, [...placed].join(' '));
    writeLink({ ...link, cursor: message.board.cursor });

    if (current.length === 0 && made.length > 0) figma.viewport.scrollAndZoomIntoView(made);

    send({
      type: 'placed',
      created: plan.create.length,
      updated: plan.update.length,
      removed: plan.remove.length,
      nodes: syncPayload(after.map((c) => c.card)),
    });
  } finally {
    busy = false;
  }
}

function unlink() {
  for (const { node } of tagged()) node.setPluginData(TAG, '');
  figma.currentPage.setPluginData(PLACED, '');
  writeLink(null);
}

async function init() {
  const raw = (await figma.clientStorage.getAsync(SAVED)) as Saved | undefined;
  send({
    type: 'init',
    saved: raw ?? { serverId: 'ga', token: null },
    link: readLink(),
    fileKey: fileKey(),
    fileName: figma.root.name,
  });
}

// Moving stickies around changes only the layout Resigna keeps; tell the panel, at most every 3 s.
let layoutTimer: ReturnType<typeof setTimeout> | null = null;
function layoutChanged() {
  if (busy || !readLink()) return;
  if (layoutTimer) clearTimeout(layoutTimer);
  layoutTimer = setTimeout(() => {
    layoutTimer = null;
    if (busy || !readLink()) return;
    send({ type: 'layout', nodes: syncPayload(tagged().map((c) => c.card)) });
  }, 3000);
}
figma.currentPage.on('nodechange', layoutChanged);
figma.on('currentpagechange', () => {
  figma.currentPage.on('nodechange', layoutChanged);
  void init();
});

figma.ui.onmessage = async (message: ToMain) => {
  try {
    switch (message.type) {
      case 'ready':
        await init();
        break;
      case 'save':
        await figma.clientStorage.setAsync(SAVED, message.saved);
        break;
      case 'open':
        figma.openExternal(message.url);
        break;
      case 'notify':
        figma.notify(message.text, { error: message.error === true });
        break;
      case 'link':
        writeLink(message.link);
        break;
      case 'unlink':
        unlink();
        break;
      case 'cursor': {
        const link = readLink();
        if (link) writeLink({ ...link, cursor: message.cursor });
        break;
      }
      case 'place':
        await place(message);
        break;
    }
  } catch (error) {
    send({ type: 'failed', message: error instanceof Error ? error.message : String(error) });
  }
};
