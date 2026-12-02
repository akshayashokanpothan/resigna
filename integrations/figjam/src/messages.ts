import type { DesignModel, PlacedTag } from './design';
import type { ApplyResult, Board, BoardOp } from './layout';

/** Which Resigna the plugin talks to. */
export interface Server {
  id: 'ga' | 'ba' | 'local';
  label: string;
  url: string;
}

export const SERVERS: Server[] = [
  { id: 'ga', label: 'Resigna', url: 'https://app.resigna.akshayashokanpothan.com' },
  { id: 'ba', label: 'Resigna Beta', url: 'https://appbeta.resigna.akshayashokanpothan.com' },
  { id: 'local', label: 'Local (development)', url: 'http://localhost:3000' },
];

/** What this page of the FigJam file is linked to (stored on the page). */
export interface PageLink {
  serverId: Server['id'];
  projectId: string;
  projectName: string;
  studyId: string | null;
  canvasId: string;
  cursor: number;
}

export interface Saved {
  serverId: Server['id'];
  token: string | null;
}

export interface SyncNode {
  externalNodeId: string;
  type: string;
  itemId: string;
  themeId: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** UI → main thread. */
export type ToMain =
  | { type: 'ready' }
  | { type: 'save'; saved: Saved }
  | { type: 'open'; url: string }
  | { type: 'notify'; text: string; error?: boolean }
  | { type: 'link'; link: PageLink }
  | { type: 'unlink' }
  | {
      type: 'place';
      board: Board;
      serverUrl: string;
      again?: boolean;
      /** Board changes Resigna just applied: retag before placing. */
      applied?: { ops: BoardOp[]; results: ApplyResult[] };
    }
  | { type: 'cursor'; cursor: number }
  /** Look for changes people made on the board. */
  | { type: 'collect' }
  /** Figma design files: draw an artifact (in place of `replaceNodeId` when updating). */
  | { type: 'draw'; model: DesignModel; tag: PlacedTag; replaceNodeId?: string }
  /** Figma design files: list the artifacts placed on this page. */
  | { type: 'list-placed' };

/** An artifact placed on this page of a Figma design file. */
export interface PlacedFrame {
  nodeId: string;
  name: string;
  tag: PlacedTag;
}

/** Main thread → UI. */
export type ToUi =
  | { type: 'init'; saved: Saved; link: PageLink | null; fileKey: string; fileName: string }
  | {
      type: 'placed';
      created: number;
      updated: number;
      removed: number;
      nodes: SyncNode[];
    }
  | { type: 'layout'; nodes: SyncNode[] }
  | { type: 'collected'; ops: BoardOp[] }
  | { type: 'failed'; message: string }
  /** Figma design files: the panel starts in design mode. */
  | { type: 'init-design'; saved: Saved; placed: PlacedFrame[] }
  | { type: 'drawn'; placed: PlacedFrame[]; updated: boolean }
  | { type: 'placed-list'; placed: PlacedFrame[] };
