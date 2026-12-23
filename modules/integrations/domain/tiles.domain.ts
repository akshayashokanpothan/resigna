import type { MeetingConnection, MeetingSetup } from '../meetings/client';
import { ACCOUNT_PROVIDERS, PROVIDERS, type AccountProvider } from '../meetings/providers';
import type { ApiToken } from '../types/integrations.types';

/**
 * The Integrations screen as a grid of app cards. Each card says whether the
 * app is connected and offers one action underneath: connect it, or manage it.
 */

export type IntegrationId = 'figjam' | AccountProvider;

export type TileStatus = 'connected' | 'attention' | 'available' | 'unavailable';

export interface IntegrationTile {
  id: IntegrationId;
  name: string;
  description: string;
  status: TileStatus;
  /** Who or what is connected, e.g. an email or "2 accounts". */
  detail: string | null;
  action:
    | { kind: 'manage'; label: string }
    | { kind: 'connect'; label: string; provider: AccountProvider }
    | { kind: 'disabled'; label: string };
}

const DESCRIPTIONS: Record<IntegrationId, string> = {
  figjam: 'Two-way board sync',
  google: 'Import Meet transcripts',
  zoom: 'Import Zoom transcripts',
  microsoft: 'Import Teams transcripts',
  miro: 'Import board stickies',
  linear: 'Create tickets from insights',
};

function accountsLabel(list: MeetingConnection[]): string | null {
  if (list.length === 0) return null;
  if (list.length === 1) return list[0]!.accountEmail ?? list[0]!.accountName ?? '1 account';
  return `${list.length} accounts`;
}

export function buildTiles(input: {
  plugins: ApiToken[];
  connections: MeetingConnection[];
  setup: MeetingSetup | undefined;
}): IntegrationTile[] {
  const figjam: IntegrationTile = {
    id: 'figjam',
    name: 'FigJam',
    description: DESCRIPTIONS.figjam,
    status: input.plugins.length ? 'connected' : 'available',
    detail: input.plugins.length
      ? input.plugins.length === 1
        ? '1 plugin signed in'
        : `${input.plugins.length} plugins signed in`
      : null,
    action: input.plugins.length
      ? { kind: 'manage', label: 'Manage' }
      : { kind: 'manage', label: 'Get the plugin' },
  };

  const accounts = ACCOUNT_PROVIDERS.map((provider): IntegrationTile => {
    const mine = input.connections.filter((c) => c.provider === provider);
    const configured = input.setup?.providers[provider];
    const needsAttention = mine.some((c) => c.status === 'needs_reconnect');
    const base = {
      id: provider,
      name: PROVIDERS[provider].meetingLabel,
      description: DESCRIPTIONS[provider],
      detail: accountsLabel(mine),
    };
    if (mine.length) {
      return {
        ...base,
        status: needsAttention ? 'attention' : 'connected',
        action: { kind: 'manage', label: needsAttention ? 'Reconnect' : 'Manage' },
      };
    }
    if (configured === false) {
      return {
        ...base,
        status: 'unavailable',
        action: { kind: 'disabled', label: 'Not set up yet' },
      };
    }
    return {
      ...base,
      status: 'available',
      action: { kind: 'connect', label: 'Connect', provider },
    };
  });

  return [figjam, ...accounts];
}

/** Apps planned next, shown on the "more on the way" card. */
export const COMING_SOON = ['Notion', 'Slack', 'Zendesk'];
