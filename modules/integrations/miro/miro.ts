/**
 * Miro board imports (Phase 7f part 2). Pure helpers, free of network and
 * secrets so they can be tested: reading Miro's answers, and planning which
 * frames and stickies become suggested themes and observations. The calls are
 * in miro.server.ts.
 *
 * One-way, Miro → Resigna. A frame becomes a suggested theme; a sticky becomes
 * a suggested observation, in its frame's theme. Importing the same board
 * again adds only what is new, renames a frame's theme and updates a sticky's
 * words while they still wait for review, and leaves the rest alone.
 */

type Json = Record<string, unknown>;

export interface MiroBoard {
  id: string;
  name: string;
  modifiedAt: string | null;
}

export interface MiroItem {
  id: string;
  type: 'frame' | 'sticky_note';
  /** A frame's title, or a sticky's words as plain text. */
  text: string;
  /** The frame it sits in, if any. */
  parentId: string | null;
  x: number;
  y: number;
  width: number | null;
  height: number | null;
}

/** What an earlier import made from this board (canvas_nodes + the item's state). */
export interface KnownNode {
  externalNodeId: string;
  type: 'theme' | 'observation';
  itemId: string;
  parentThemeId: string | null;
  /** Still waiting for review: its words may follow the board. */
  pending: boolean;
  /** Its current words (theme name or observation content). */
  text: string;
}

/** api_canvas_apply ops (migration 0025). */
export type ImportOp =
  | { op: 'create_theme'; nodeId: string; name: string }
  | { op: 'rename_theme'; nodeId: string; themeId: string; name: string }
  | { op: 'create_observation'; nodeId: string; content: string; themeId?: string }
  | { op: 'edit_observation'; nodeId: string; observationId: string; content: string };

export interface ImportPlan {
  /** Frames first, so stickies can be put in their new themes. */
  themeOps: ImportOp[];
  /** Created with `themeId` filled in from the frame's theme (new or known). */
  observationOps: (ImportOp & { parentNodeId: string | null })[];
}

const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Miro's rich text (a little HTML) as plain words. */
export function miroText(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code =
          e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** GET /v2/boards → boards. */
export function miroBoards(json: Json): MiroBoard[] {
  const data = Array.isArray(json.data) ? (json.data as Json[]) : [];
  return data.flatMap((b) => {
    const id = str(b.id);
    if (!id) return [];
    return [{ id, name: str(b.name) ?? 'Untitled board', modifiedAt: str(b.modifiedAt) }];
  });
}

/** GET /v2/boards/:id/items → frames and stickies. */
export function miroItems(json: Json): MiroItem[] {
  const data = Array.isArray(json.data) ? (json.data as Json[]) : [];
  return data.flatMap((i) => {
    const id = str(i.id);
    const type = i.type;
    if (!id || (type !== 'frame' && type !== 'sticky_note')) return [];
    const d = (i.data ?? {}) as Json;
    const pos = (i.position ?? {}) as Json;
    const geo = (i.geometry ?? {}) as Json;
    const parent = (i.parent ?? {}) as Json;
    return [
      {
        id,
        type,
        text: type === 'frame' ? (str(d.title)?.trim() ?? '') : miroText(str(d.content)),
        parentId: str(parent.id),
        x: num(pos.x) ?? 0,
        y: num(pos.y) ?? 0,
        width: num(geo.width),
        height: num(geo.height),
      },
    ];
  });
}

/** Frame names Miro makes up ("Frame 1") don't become themes unless renamed. */
export function isDefaultFrameName(name: string): boolean {
  return /^frame\s*\d*$/i.test(name.trim());
}

/** What to send to Resigna for this board, given what earlier imports made. */
export function planMiroImport(items: MiroItem[], known: KnownNode[]): ImportPlan {
  const byNode = new Map(known.map((k) => [k.externalNodeId, k]));
  const frames = new Map(items.filter((i) => i.type === 'frame').map((f) => [f.id, f]));
  const themeOps: ImportOp[] = [];
  const observationOps: ImportPlan['observationOps'] = [];
  /** Frames that are (or will be) a theme. */
  const themed = new Set<string>();

  for (const frame of frames.values()) {
    const name = frame.text.slice(0, 200);
    const seen = byNode.get(frame.id);
    if (seen?.type === 'theme') {
      themed.add(frame.id);
      if (seen.pending && name && !isDefaultFrameName(name) && name !== seen.text) {
        themeOps.push({ op: 'rename_theme', nodeId: frame.id, themeId: seen.itemId, name });
      }
      continue;
    }
    if (!name || isDefaultFrameName(name)) continue;
    themeOps.push({ op: 'create_theme', nodeId: frame.id, name });
    themed.add(frame.id);
  }

  for (const sticky of items) {
    if (sticky.type !== 'sticky_note') continue;
    const content = sticky.text.slice(0, 2000);
    if (!content) continue;
    const parentNodeId = sticky.parentId && themed.has(sticky.parentId) ? sticky.parentId : null;
    const seen = byNode.get(sticky.id);
    if (seen?.type === 'observation') {
      if (seen.pending && content !== seen.text) {
        observationOps.push({
          op: 'edit_observation',
          nodeId: sticky.id,
          observationId: seen.itemId,
          content,
          parentNodeId,
        });
      }
      continue;
    }
    observationOps.push({ op: 'create_observation', nodeId: sticky.id, content, parentNodeId });
  }

  return { themeOps, observationOps };
}

/** How an import went, for the person. */
export interface MiroImportResult {
  boardName: string;
  themes: number;
  observations: number;
  updated: number;
  /** Items Resigna couldn't take (e.g. a theme that was deleted). */
  skipped: number;
}

export function summarizeMiroImport(r: MiroImportResult): string {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const parts: string[] = [];
  if (r.themes) parts.push(plural(r.themes, 'theme', 'themes'));
  if (r.observations) parts.push(plural(r.observations, 'observation', 'observations'));
  const made = parts.length ? `${parts.join(' and ')} from “${r.boardName}” wait for review` : '';
  const updated = r.updated ? `${plural(r.updated, 'suggestion', 'suggestions')} updated` : '';
  const text = [made, updated].filter(Boolean).join('; ');
  return text ? `${text[0]!.toUpperCase()}${text.slice(1)}.` : `Nothing new on “${r.boardName}”.`;
}
