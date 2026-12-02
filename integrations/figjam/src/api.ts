/**
 * The panel's calls to the Resigna API (docs/api/v1.md). Runs in the plugin's
 * panel, which may make network calls to the domains in manifest.json.
 */
import type { ArtifactDetail, ArtifactSummary } from './design';
import type { ApplyResult, Board, BoardOp } from './layout';
import type { SyncNode } from './messages';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface DeviceStart {
  deviceCode: string;
  userCode: string;
  verificationUriComplete: string;
  expiresIn: number;
  interval: number;
}

export interface Project {
  id: string;
  name: string;
}

export interface Study {
  id: string;
  title: string;
}

export interface Change {
  seq: number;
}

export function createApi(baseUrl: string, getToken: () => string | null) {
  const root = `${baseUrl.replace(/\/$/, '')}/api/v1`;

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = getToken();
    const response = await fetch(`${root}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      const error = json.error;
      if (typeof error === 'string') throw new ApiError(response.status, error, error);
      const e = (error ?? {}) as { code?: string; message?: string };
      throw new ApiError(
        response.status,
        e.code ?? 'server_error',
        e.message ?? `Resigna answered ${response.status}.`,
      );
    }
    return json as T;
  }

  return {
    startSignIn: (clientName = 'FigJam plugin') =>
      call<DeviceStart>('POST', '/auth/device', { clientName }),
    /** null while the person hasn't approved yet. */
    async finishSignIn(deviceCode: string): Promise<string | null> {
      try {
        const r = await call<{ accessToken: string }>('POST', '/auth/token', { deviceCode });
        return r.accessToken;
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.code === 'authorization_pending' || error.code === 'slow_down')
        ) {
          return null;
        }
        throw error;
      }
    },
    signOut: () => call<unknown>('DELETE', '/auth/token'),
    projects: () => call<{ projects: Project[] }>('GET', '/projects?limit=200'),
    studies: (projectId: string) =>
      call<{ studies: Study[] }>('GET', `/projects/${projectId}/studies`),
    board: async (projectId: string, studyId: string | null) =>
      (
        await call<{ board: Board }>(
          'GET',
          `/projects/${projectId}/board${studyId ? `?studyId=${encodeURIComponent(studyId)}` : ''}`,
        )
      ).board,
    changes: (projectId: string, since: number) =>
      call<{ changes: Change[]; cursor: number; hasMore: boolean }>(
        'GET',
        `/projects/${projectId}/changes?since=${since}&limit=1`,
      ),
    linkCanvas: (
      projectId: string,
      input: { fileKey: string; name: string; studyId: string | null },
    ) =>
      call<{ canvas: { id: string } }>('POST', `/projects/${projectId}/canvases`, {
        tool: 'figjam',
        ...input,
      }),
    syncNodes: (projectId: string, canvasId: string, nodes: SyncNode[]) =>
      call<{ cards: number }>('PUT', `/projects/${projectId}/canvases/${canvasId}/nodes`, {
        nodes,
      }),
    artifacts: (projectId: string) =>
      call<{ artifacts: ArtifactSummary[] }>('GET', `/projects/${projectId}/artifacts`),
    artifact: async (projectId: string, artifactId: string) =>
      (
        await call<{ artifact: ArtifactDetail }>(
          'GET',
          `/projects/${projectId}/artifacts/${encodeURIComponent(artifactId)}`,
        )
      ).artifact,
    applyChanges: (projectId: string, canvasId: string, ops: BoardOp[]) =>
      call<{ results: ApplyResult[] }>(
        'POST',
        `/projects/${projectId}/canvases/${canvasId}/apply`,
        { ops },
      ),
  };
}

export type Api = ReturnType<typeof createApi>;
