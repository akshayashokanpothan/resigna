import { describe, expect, it } from 'vitest';
import type { MeetingConnection } from '../meetings/client';
import type { ApiToken } from '../types/integrations.types';
import { buildTiles } from './tiles.domain';

const at = '2026-12-02T00:00:00Z';
const conn = (over: Partial<MeetingConnection>): MeetingConnection => ({
  id: 'c',
  provider: 'google',
  accountEmail: 'a@x.com',
  accountName: null,
  status: 'active',
  lastError: null,
  autoProjectId: null,
  autoStudyId: null,
  autoTitleFilter: null,
  lastCheckedAt: null,
  createdAt: at,
  ...over,
});
const plugin: ApiToken = {
  id: 't',
  name: 'FigJam plugin',
  kind: 'plugin',
  prefix: 'rsg_x',
  scopes: ['read', 'write'],
  expiresAt: null,
  lastUsedAt: null,
  revokedAt: null,
  createdAt: at,
};
const setup = {
  providers: { google: true, zoom: true, microsoft: false, miro: false, linear: false },
  dailyCheck: false,
};

describe('integration cards', () => {
  it('lists FigJam, Meet, Zoom, Teams, Miro and Linear in that order', () => {
    expect(buildTiles({ plugins: [], connections: [], setup }).map((t) => t.id)).toEqual([
      'figjam',
      'google',
      'zoom',
      'microsoft',
      'miro',
      'linear',
    ]);
  });

  it('offers Connect, or says an app is not set up', () => {
    const [, google, , teams] = buildTiles({ plugins: [], connections: [], setup });
    expect(google!.action).toEqual({ kind: 'connect', label: 'Connect', provider: 'google' });
    expect(teams!.status).toBe('unavailable');
    expect(teams!.action.kind).toBe('disabled');
  });

  it('shows connected accounts and asks to sign in again when one expired', () => {
    const tiles = buildTiles({
      plugins: [plugin],
      connections: [
        conn({}),
        conn({ id: 'd', provider: 'zoom', status: 'needs_reconnect' }),
        conn({ id: 'e', provider: 'zoom' }),
      ],
      setup,
    });
    expect(tiles[0]).toMatchObject({ status: 'connected', detail: '1 plugin signed in' });
    expect(tiles[1]).toMatchObject({
      status: 'connected',
      detail: 'a@x.com',
      action: { kind: 'manage', label: 'Manage' },
    });
    expect(tiles[2]).toMatchObject({
      status: 'attention',
      detail: '2 accounts',
      action: { label: 'Reconnect' },
    });
  });

  it('keeps Connect while the server setup is still loading', () => {
    expect(buildTiles({ plugins: [], connections: [], setup: undefined })[3]!.action.kind).toBe(
      'connect',
    );
  });
});
