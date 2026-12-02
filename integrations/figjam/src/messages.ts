import type { ApplyResult, Board, BoardOp } from './layout';

/** Which Resigna the plugin talks to. */
export interface Server {
  id: 'ga' | 'ba' | 'local';
  label: string;
  url: string;
}

/** The plugin's help page on the Resigna site (setup, data use, privacy). */
export const HELP_URL = 'https://resigna.akshayashokanpothan.com/figjam';

/** Set to true by `build.mjs --release` (the build published to Figma Community). */
declare const __RELEASE__: boolean | undefined;

const GA: Server = {
  id: 'ga',
  label: 'Resigna',
  url: 'https://app.resigna.akshayashokanpothan.com',
};

/**
 * The servers people can pick. The published plugin talks only to Resigna (GA); development
 * builds also offer Resigna Beta and a local `npm run dev` (Akshay's choice, 1 Dec 2026).
 * Written as one expression so the release build drops the other hosts entirely.
 */
export const SERVERS: Server[] =
  typeof __RELEASE__ !== 'undefined' && __RELEASE__
    ? [GA]
    : [
        GA,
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
  | { type: 'collect' };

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
  | { type: 'failed'; message: string };
