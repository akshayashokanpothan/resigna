import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ReconnectError, accessToken, type ConnectionRow } from '../meetings/meetings.server';
import {
  miroBoards,
  miroItems,
  planMiroImport,
  type ImportOp,
  type KnownNode,
  type MiroBoard,
  type MiroImportResult,
  type MiroItem,
} from './miro';

/**
 * Talking to Miro (Phase 7f part 2), with the connection owner's own sign-in,
 * and turning a board into suggestions through the board functions of 0024,
 * 0025 and 0027. Everything runs as the caller, so RLS applies.
 */

type Json = Record<string, unknown>;

const API = 'https://api.miro.com/v2';
/** Enough for any research board; a page holds 50. */
const MAX_PAGES = 40;

async function getJson(url: string, token: string): Promise<Json> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new ReconnectError('Miro sign-in expired.');
  if (res.status === 403) throw new Error('Miro refused access to this board.');
  if (res.status === 404) throw new Error('That board is gone, or you no longer have access.');
  if (!res.ok) throw new Error(`Miro answered ${res.status}.`);
  return (await res.json()) as Json;
}

/** Boards the person can open, most recently changed first. */
export async function listBoards(token: string): Promise<MiroBoard[]> {
  const out: MiroBoard[] = [];
  for (let page = 0; page < 4; page++) {
    const q = new URLSearchParams({
      limit: '50',
      offset: String(page * 50),
      sort: 'last_modified',
    });
    const j = await getJson(`${API}/boards?${q}`, token);
    const boards = miroBoards(j);
    out.push(...boards);
    const total = typeof j.total === 'number' ? j.total : 0;
    if (boards.length < 50 || out.length >= total) break;
  }
  return out;
}

async function boardName(token: string, boardId: string): Promise<string> {
  const j = await getJson(`${API}/boards/${encodeURIComponent(boardId)}`, token);
  return typeof j.name === 'string' && j.name ? j.name : 'Miro board';
}

async function itemsOfType(
  token: string,
  boardId: string,
  type: 'frame' | 'sticky_note',
): Promise<MiroItem[]> {
  const out: MiroItem[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const q = new URLSearchParams({ type, limit: '50' });
    if (cursor) q.set('cursor', cursor);
    const j = await getJson(`${API}/boards/${encodeURIComponent(boardId)}/items?${q}`, token);
    out.push(...miroItems(j));
    cursor = typeof j.cursor === 'string' && j.cursor ? j.cursor : null;
    if (!cursor) break;
  }
  return out;
}

type Supabase = SupabaseClient;
type Row = Record<string, unknown>;

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** What earlier imports of this board made, with whether each still waits for review. */
async function knownNodes(supabase: Supabase, canvasId: string): Promise<KnownNode[]> {
  const { data, error } = await supabase
    .from('canvas_nodes')
    .select('external_node_id, node_type, observation_id, theme_id, parent_theme_id')
    .eq('canvas_id', canvasId)
    .in('node_type', ['theme', 'observation'])
    .not('external_node_id', 'is', null);
  check(error);
  const nodes = (data ?? []) as Row[];
  const themeIds = nodes.filter((n) => n.theme_id).map((n) => n.theme_id as string);
  const obsIds = nodes.filter((n) => n.observation_id).map((n) => n.observation_id as string);
  const [themes, observations] = await Promise.all([
    themeIds.length
      ? supabase.from('themes').select('id, name, validation_status').in('id', themeIds)
      : Promise.resolve({ data: [], error: null }),
    obsIds.length
      ? supabase.from('observations').select('id, content, validation_status').in('id', obsIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  check(themes.error);
  check(observations.error);
  const state = new Map<string, { text: string; status: string }>();
  for (const t of (themes.data ?? []) as Row[]) {
    state.set(t.id as string, { text: t.name as string, status: t.validation_status as string });
  }
  for (const o of (observations.data ?? []) as Row[]) {
    state.set(o.id as string, { text: o.content as string, status: o.validation_status as string });
  }
  return nodes.flatMap((n): KnownNode[] => {
    const itemId = (n.theme_id ?? n.observation_id) as string | null;
    const s = itemId ? state.get(itemId) : undefined;
    if (!itemId) return [];
    return [
      {
        externalNodeId: n.external_node_id as string,
        type: n.node_type as 'theme' | 'observation',
        itemId,
        parentThemeId: (n.parent_theme_id as string | null) ?? null,
        pending: s ? s.status === 'suggested' || s.status === 'draft' : false,
        text: s?.text ?? '',
      },
    ];
  });
}

interface ApplyResult {
  nodeId: string | null;
  op: string;
  applied: boolean;
  id: string | null;
}

async function apply(supabase: Supabase, canvasId: string, ops: ImportOp[]) {
  const out: ApplyResult[] = [];
  for (let i = 0; i < ops.length; i += 500) {
    const { data, error } = await supabase.rpc('api_canvas_apply', {
      p_canvas_id: canvasId,
      p_ops: ops.slice(i, i + 500),
    });
    check(error);
    out.push(...((data ?? []) as ApplyResult[]));
  }
  return out;
}

/**
 * Imports a board into a project (and study): frames as suggested themes,
 * stickies as suggested observations. Safe to run again.
 */
export async function importBoard(
  supabase: Supabase,
  input: {
    connection: Pick<ConnectionRow, 'id' | 'provider'>;
    projectId: string;
    studyId: string | null;
    boardId: string;
  },
): Promise<MiroImportResult> {
  const token = await accessToken(supabase, input.connection);
  const [name, frames, stickies] = await Promise.all([
    boardName(token, input.boardId),
    itemsOfType(token, input.boardId, 'frame'),
    itemsOfType(token, input.boardId, 'sticky_note'),
  ]);
  const items = [...frames, ...stickies];

  const linked = await supabase.rpc('api_link_canvas', {
    p_project_id: input.projectId,
    p_study_id: input.studyId,
    p_tool: 'miro',
    p_file_key: input.boardId,
    p_name: `Miro · ${name}`.slice(0, 200),
  });
  check(linked.error);
  const canvasId = linked.data as string;

  const known = await knownNodes(supabase, canvasId);
  const plan = planMiroImport(items, known);

  // Frames first; their new themes' ids then go on the stickies inside them.
  const themeResults = await apply(supabase, canvasId, plan.themeOps);
  const themeOf = new Map<string, string>();
  for (const k of known) if (k.type === 'theme') themeOf.set(k.externalNodeId, k.itemId);
  for (const r of themeResults) {
    if (r.applied && r.op === 'create_theme' && r.nodeId && r.id) themeOf.set(r.nodeId, r.id);
  }
  const observationOps: ImportOp[] = plan.observationOps.map(({ parentNodeId, ...op }) => {
    if (op.op !== 'create_observation') return op;
    const themeId = parentNodeId ? themeOf.get(parentNodeId) : undefined;
    return themeId ? { ...op, themeId } : op;
  });
  const obsResults = await apply(supabase, canvasId, observationOps);

  // Remember which Miro item is which, for the next import.
  const byId = new Map(items.map((i) => [i.id, i]));
  const nodes = new Map<string, Json>();
  const node = (externalNodeId: string, type: string, itemId: string, themeId: string | null) => {
    const item = byId.get(externalNodeId);
    nodes.set(externalNodeId, {
      externalNodeId,
      type,
      itemId,
      themeId,
      x: item?.x ?? 0,
      y: item?.y ?? 0,
      width: item?.width ?? null,
      height: item?.height ?? null,
    });
  };
  for (const k of known) node(k.externalNodeId, k.type, k.itemId, k.parentThemeId);
  for (const r of themeResults) {
    if (r.applied && r.op === 'create_theme' && r.nodeId && r.id)
      node(r.nodeId, 'theme', r.id, null);
  }
  for (const r of obsResults) {
    if (!r.applied || r.op !== 'create_observation' || !r.nodeId || !r.id) continue;
    const parent = byId.get(r.nodeId)?.parentId;
    node(r.nodeId, 'observation', r.id, (parent && themeOf.get(parent)) ?? null);
  }
  const synced = await supabase.rpc('api_sync_canvas_nodes', {
    p_canvas_id: canvasId,
    p_nodes: [...nodes.values()],
  });
  check(synced.error);

  const all = [...themeResults, ...obsResults];
  const made = (op: string) => all.filter((r) => r.applied && r.op === op).length;
  return {
    boardName: name,
    themes: made('create_theme'),
    observations: made('create_observation'),
    updated: made('rename_theme') + made('edit_observation'),
    skipped: all.filter((r) => !r.applied).length,
  };
}
