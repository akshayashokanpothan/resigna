'use client';

import { CalendarClock, Plus, RefreshCw, Trash2 } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { formatRelativeDate } from '@/shared/utils/format';
import type { IntegrationId } from '../domain/tiles.domain';
import { connectUrl, type MeetingConnection } from '../meetings/client';
import { PROVIDERS } from '../meetings/providers';
import type { ApiToken } from '../types/integrations.types';

const rowClass =
  'flex min-h-14 items-center justify-between gap-4 px-4 py-3 max-sm:flex-col max-sm:items-start';

/**
 * Manage one app from its card: the accounts (or plugin sign-ins) connected,
 * with reconnect, daily import and disconnect.
 */
export function IntegrationManageDialog({
  id,
  plugins,
  connections,
  returnTo,
  onClose,
  onDailyImport,
  onDisconnectMeeting,
  onDisconnectPlugin,
}: {
  id: IntegrationId | null;
  plugins: ApiToken[];
  connections: MeetingConnection[];
  returnTo: string;
  onClose: () => void;
  onDailyImport: (connection: MeetingConnection) => void;
  onDisconnectMeeting: (connection: MeetingConnection) => void;
  onDisconnectPlugin: (token: ApiToken) => void;
}) {
  const title = id === 'figjam' ? 'FigJam' : id ? PROVIDERS[id].meetingLabel : '';
  return (
    <Dialog
      open={!!id}
      onClose={onClose}
      size="lg"
      title={title}
      description={
        id === 'figjam'
          ? 'The Resigna plugin keeps a FigJam board and your project’s themes in step, both ways. Each sign-in acts as you and sees only what you can see.'
          : id === 'linear'
            ? 'Only you can use this account. Resigna creates the tickets you ask for from insights and reads their status. Tickets stay in Linear if you disconnect.'
            : id === 'miro'
              ? 'Only you can use these accounts. Resigna only reads boards you pick to import, and what you imported stays if you disconnect.'
              : 'Only you can use these accounts. Resigna only reads meeting transcripts, and imported sources stay if you disconnect.'
      }
    >
      {id === 'figjam' ? (
        plugins.length === 0 ? (
          <ol className="flex list-decimal flex-col gap-2 pl-5 type-body-sm text-fg-secondary">
            <li>In FigJam, open a board and choose Resources → Plugins → Resigna.</li>
            <li>Press Sign in. The plugin shows a short code.</li>
            <li>Approve the code in Resigna. The plugin then shows up here.</li>
          </ol>
        ) : (
          <ul
            role="list"
            className="flex flex-col divide-y divide-border rounded-card border border-border"
          >
            {plugins.map((t) => (
              <li key={t.id} className={rowClass}>
                <div className="min-w-0 max-sm:max-w-full">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="break-words text-[13px] font-medium text-fg">{t.name}</span>
                    <Badge tone={t.scopes.includes('write') ? 'accent' : 'neutral'}>
                      {t.scopes.includes('write') ? 'Read and write' : 'Read only'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-fg-secondary">
                    signed in {formatRelativeDate(t.createdAt)} ·{' '}
                    {t.lastUsedAt ? `last used ${formatRelativeDate(t.lastUsedAt)}` : 'never used'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={Trash2}
                  onClick={() => onDisconnectPlugin(t)}
                  aria-label={`Disconnect ${t.name}`}
                >
                  Disconnect
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : id ? (
        <div className="flex flex-col gap-4">
          <ul
            role="list"
            className="flex flex-col divide-y divide-border rounded-card border border-border"
          >
            {connections
              .filter((c) => c.provider === id)
              .map((c) => {
                const who = c.accountEmail ?? c.accountName ?? PROVIDERS[c.provider].label;
                return (
                  <li key={c.id} className={rowClass}>
                    <div className="min-w-0 max-sm:max-w-full">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 break-all text-[13px] font-medium text-fg">
                          {who}
                        </span>
                        {c.status === 'active' ? (
                          <Badge tone="success">Connected</Badge>
                        ) : (
                          <Badge tone="warning">Sign in again</Badge>
                        )}
                        {c.autoProjectId && <Badge tone="accent">Daily import on</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-fg-secondary">
                        connected {formatRelativeDate(c.createdAt)}
                        {c.lastCheckedAt ? ` · checked ${formatRelativeDate(c.lastCheckedAt)}` : ''}
                      </p>
                      {c.status === 'needs_reconnect' && c.lastError && (
                        <p className="mt-0.5 text-xs text-warning-text">{c.lastError}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1 max-sm:max-w-full max-sm:flex-wrap">
                      {c.status === 'needs_reconnect' && (
                        <a
                          href={connectUrl(c.provider, returnTo)}
                          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                        >
                          <RefreshCw aria-hidden="true" />
                          Reconnect
                        </a>
                      )}
                      {c.provider !== 'miro' && c.provider !== 'linear' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          leadingIcon={CalendarClock}
                          onClick={() => onDailyImport(c)}
                          aria-label={`Daily import for ${who}`}
                        >
                          Daily import
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        leadingIcon={Trash2}
                        onClick={() => onDisconnectMeeting(c)}
                        aria-label={`Disconnect ${who}`}
                      >
                        Disconnect
                      </Button>
                    </div>
                  </li>
                );
              })}
          </ul>
          <div className="flex justify-between gap-2">
            <a
              href={connectUrl(id, returnTo)}
              className={buttonVariants({ variant: 'ghost', size: 'md' })}
            >
              <Plus aria-hidden="true" />
              Connect another account
            </a>
            <Button variant="secondary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
