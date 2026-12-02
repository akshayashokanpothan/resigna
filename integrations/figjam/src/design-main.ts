/// <reference types="@figma/plugin-typings" />
/**
 * The main thread in a Figma design file (Phase 7f): draws an artifact as
 * auto-layout frames, and redraws it in place when Resigna has a new version.
 * Every line links back to its evidence in Resigna.
 */
import { readPlacedTag, type DesignLine, type DesignModel, type PlacedTag } from './design';
import type { PlacedFrame, Saved, ToMain, ToUi } from './messages';

const TAG = 'resigna.artifact';
const SAVED = 'resigna.saved';

const INK = { r: 0.09, g: 0.1, b: 0.13 };
const MUTED = { r: 0.38, g: 0.4, b: 0.45 };
const ACCENT = { r: 0.43, g: 0.36, b: 0.96 };
const CARD = { r: 0.965, g: 0.965, b: 0.975 };
const QUOTE = { r: 0.93, g: 0.95, b: 1 };
const LINE = { r: 0.89, g: 0.9, b: 0.92 };

const COLUMN = 260;
const LABEL = 160;
const GAP = 16;

const solid = (color: RGB): SolidPaint => ({ type: 'SOLID', color });

const FONTS = {
  regular: { family: 'Inter', style: 'Regular' },
  medium: { family: 'Inter', style: 'Medium' },
  semibold: { family: 'Inter', style: 'Semi Bold' },
  bold: { family: 'Inter', style: 'Bold' },
  italic: { family: 'Inter', style: 'Italic' },
} satisfies Record<string, FontName>;

function send(message: ToUi) {
  figma.ui.postMessage(message);
}

function frame(name: string, direction: 'VERTICAL' | 'HORIZONTAL', gap: number): FrameNode {
  const f = figma.createFrame();
  f.name = name;
  f.layoutMode = direction;
  f.itemSpacing = gap;
  f.primaryAxisSizingMode = 'AUTO';
  f.counterAxisSizingMode = 'AUTO';
  f.fills = [];
  f.clipsContent = false;
  return f;
}

function text(
  parent: FrameNode,
  value: string,
  font: FontName,
  size: number,
  color: RGB,
  url?: string,
): TextNode {
  const t = figma.createText();
  t.fontName = font;
  t.fontSize = size;
  t.lineHeight = { unit: 'PERCENT', value: 145 };
  t.characters = value;
  t.fills = [solid(color)];
  if (url) t.hyperlink = { type: 'URL', value: url };
  parent.appendChild(t);
  t.layoutSizingHorizontal = 'FILL';
  t.textAutoResize = 'HEIGHT';
  return t;
}

function card(parent: FrameNode, line: DesignLine) {
  const c = frame('Line', 'VERTICAL', 6);
  c.paddingTop = c.paddingBottom = 12;
  c.paddingLeft = c.paddingRight = 14;
  c.cornerRadius = 10;
  c.fills = [solid(line.quote ? QUOTE : CARD)];
  parent.appendChild(c);
  c.layoutSizingHorizontal = 'FILL';
  if (line.quote) {
    text(c, `“${line.quote.text}”`, FONTS.italic, 14, INK, line.url);
    if (line.quote.by) text(c, `— ${line.quote.by}`, FONTS.medium, 12, MUTED, line.url);
    if (line.text) text(c, line.text, FONTS.regular, 12, MUTED);
  } else {
    text(c, line.text, FONTS.regular, 14, INK);
    if (line.evidence) text(c, `${line.evidence} ↗`, FONTS.medium, 11, ACCENT, line.url);
  }
}

function sectionLabel(parent: FrameNode, label: string) {
  text(parent, label.toUpperCase(), FONTS.semibold, 11, MUTED).letterSpacing = {
    unit: 'PERCENT',
    value: 6,
  };
}

function header(root: FrameNode, model: DesignModel) {
  const h = frame('Header', 'VERTICAL', 8);
  root.appendChild(h);
  h.layoutSizingHorizontal = 'FILL';
  sectionLabel(h, model.kindLabel);
  text(h, model.title, FONTS.bold, 28, INK);
  if (model.summary) text(h, model.summary, FONTS.regular, 15, MUTED);
  const meta = [model.basedOn, `Version ${model.version}`].filter(Boolean).join(' · ');
  text(h, meta, FONTS.regular, 12, MUTED);
  text(h, 'Open in Resigna ↗', FONTS.medium, 12, ACCENT, model.url);
}

function divider(root: FrameNode) {
  const line = figma.createRectangle();
  line.name = 'Divider';
  line.fills = [solid(LINE)];
  line.resize(10, 1);
  root.appendChild(line);
  line.layoutSizingHorizontal = 'FILL';
}

function drawStack(root: FrameNode, model: DesignModel) {
  for (const section of model.sections) {
    const s = frame(section.label, 'VERTICAL', 8);
    root.appendChild(s);
    s.layoutSizingHorizontal = 'FILL';
    sectionLabel(s, section.label);
    for (const line of section.lines) card(s, line);
  }
}

function fixedCell(parent: FrameNode, name: string, width: number): FrameNode {
  const cell = frame(name, 'VERTICAL', 8);
  parent.appendChild(cell);
  cell.counterAxisSizingMode = 'FIXED';
  // Height 1 to start: an empty cell then stays flat instead of a new frame's 100 px.
  cell.resize(width, 1);
  cell.primaryAxisSizingMode = 'AUTO';
  return cell;
}

function drawColumns(root: FrameNode, model: DesignModel) {
  const head = frame('Columns', 'HORIZONTAL', GAP);
  root.appendChild(head);
  fixedCell(head, 'Corner', LABEL);
  for (const name of model.columns) {
    const cell = fixedCell(head, name, COLUMN);
    text(cell, name, FONTS.semibold, 15, INK);
  }
  for (const section of model.sections) {
    divider(root);
    const row = frame(section.label, 'HORIZONTAL', GAP);
    root.appendChild(row);
    const label = fixedCell(row, 'Lane', LABEL);
    sectionLabel(label, section.label);
    section.cells.forEach((lines, i) => {
      const cell = fixedCell(row, model.columns[i] ?? 'Column', COLUMN);
      for (const line of lines) card(cell, line);
    });
  }
}

/** Draws an artifact as one auto-layout frame (not yet placed on the page). */
export async function drawModel(model: DesignModel): Promise<FrameNode> {
  await Promise.all(Object.values(FONTS).map((f) => figma.loadFontAsync(f)));
  const root = frame(`${model.kindLabel} · ${model.title}`, 'VERTICAL', 24);
  root.paddingTop = root.paddingBottom = root.paddingLeft = root.paddingRight = 40;
  root.cornerRadius = 16;
  root.fills = [solid({ r: 1, g: 1, b: 1 })];
  root.strokes = [solid(LINE)];
  root.strokeWeight = 1;
  // A fixed width, so text can wrap and fill it.
  const width =
    model.layout === 'columns' ? 80 + LABEL + model.columns.length * (COLUMN + GAP) : 800;
  root.counterAxisSizingMode = 'FIXED';
  root.resize(width, root.height || 1);
  root.primaryAxisSizingMode = 'AUTO';
  header(root, model);
  divider(root);
  if (model.layout === 'columns') drawColumns(root, model);
  else drawStack(root, model);
  return root;
}

async function draw(message: Extract<ToMain, { type: 'draw' }>) {
  const root = await drawModel(message.model);

  const old = message.replaceNodeId ? await figma.getNodeByIdAsync(message.replaceNodeId) : null;
  if (old && !old.removed && old.type === 'FRAME') {
    const parent = old.parent ?? figma.currentPage;
    const index = parent.children.indexOf(old);
    parent.insertChild(Math.max(index, 0), root);
    root.x = old.x;
    root.y = old.y;
    old.remove();
  } else {
    const center = figma.viewport.center;
    root.x = Math.round(center.x - root.width / 2);
    root.y = Math.round(center.y - root.height / 2);
    figma.currentPage.appendChild(root);
    figma.currentPage.selection = [root];
    figma.viewport.scrollAndZoomIntoView([root]);
  }
  root.setPluginData(TAG, JSON.stringify(message.tag satisfies PlacedTag));
  send({ type: 'drawn', placed: listPlaced(), updated: !!old });
}

function listPlaced(): PlacedFrame[] {
  const out: PlacedFrame[] = [];
  for (const node of figma.currentPage.findAllWithCriteria({
    types: ['FRAME'],
    pluginData: { keys: [TAG] },
  })) {
    const tag = readPlacedTag(node.getPluginData(TAG));
    if (tag) out.push({ nodeId: node.id, name: node.name, tag });
  }
  return out;
}

async function init() {
  const raw = (await figma.clientStorage.getAsync(SAVED)) as Saved | undefined;
  send({
    type: 'init-design',
    saved: raw ?? { serverId: 'ga', token: null },
    placed: listPlaced(),
  });
}

export function startDesign() {
  figma.on('currentpagechange', () => void init());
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
        case 'draw':
          await draw(message);
          break;
        case 'list-placed':
          send({ type: 'placed-list', placed: listPlaced() });
          break;
        default:
          break;
      }
    } catch (error) {
      send({ type: 'failed', message: error instanceof Error ? error.message : String(error) });
    }
  };
}
