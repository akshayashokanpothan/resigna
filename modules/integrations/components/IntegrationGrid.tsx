'use client';

import { Badge } from '@/shared/components/Badge';
import { buttonVariants } from '@/shared/components/Button';
import { SignalLoader } from '@/shared/components/SignalLoader';
import { cn } from '@/shared/utils/cn';
import { COMING_SOON, type IntegrationId, type IntegrationTile } from '../domain/tiles.domain';
import { connectUrl } from '../meetings/client';
import {
  FigJamLogo,
  GoogleMeetLogo,
  LinearLogo,
  MicrosoftTeamsLogo,
  MiroLogo,
  ZoomLogo,
} from './integration-logos';

const LOGOS: Record<IntegrationId, (p: { className?: string }) => React.ReactElement> = {
  figjam: FigJamLogo,
  google: GoogleMeetLogo,
  zoom: ZoomLogo,
  microsoft: MicrosoftTeamsLogo,
  miro: MiroLogo,
  linear: LinearLogo,
};

const STATUS: Record<
  IntegrationTile['status'],
  { label: string; tone: 'success' | 'warning' | 'neutral' } | null
> = {
  connected: { label: 'Connected', tone: 'success' },
  attention: { label: 'Sign in again', tone: 'warning' },
  available: null,
  unavailable: { label: 'Not set up', tone: 'neutral' },
};

const actionClass = () => buttonVariants({ variant: 'secondary', size: 'lg', fullWidth: true });

/**
 * Integrations as app cards (four to a row): a square card with the app's mark,
 * name and state, and one action underneath. The last card says more are coming.
 */
export function IntegrationGrid({
  tiles,
  returnTo,
  onManage,
}: {
  tiles: IntegrationTile[];
  /** Where a Connect sign-in comes back to. */
  returnTo: string;
  onManage: (id: IntegrationId) => void;
}) {
  return (
    <ul role="list" className="grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3 md:grid-cols-4">
      {tiles.map((tile) => {
        const Logo = LOGOS[tile.id];
        const status = STATUS[tile.status];
        return (
          <li key={tile.id} className="flex min-w-0 flex-col gap-3">
            <div
              className={cn(
                'flex min-h-56 flex-1 flex-col items-center justify-center gap-2.5 rounded-card border bg-surface p-4 text-center',
                tile.status === 'attention' ? 'border-warning' : 'border-border',
              )}
            >
              <span className="flex size-14 items-center justify-center rounded-card bg-surface-raised ring-1 ring-border">
                <Logo className="h-8 w-8" />
              </span>
              <span className="flex w-full min-w-0 flex-col items-center gap-1">
                <span className="text-[15px] font-semibold text-fg">{tile.name}</span>
                <span className="max-w-full break-words [overflow-wrap:anywhere] type-caption text-fg-secondary">
                  {tile.detail ?? tile.description}
                </span>
              </span>
              <span className="flex h-5 items-center">
                {status && (
                  <Badge tone={status.tone} dot>
                    {status.label}
                  </Badge>
                )}
              </span>
            </div>
            {tile.action.kind === 'connect' ? (
              <a
                href={connectUrl(tile.action.provider, returnTo)}
                className={actionClass()}
                aria-label={`Connect ${tile.name}`}
              >
                {tile.action.label}
              </a>
            ) : tile.action.kind === 'manage' ? (
              <button
                type="button"
                className={actionClass()}
                onClick={() => onManage(tile.id)}
                aria-label={`${tile.action.label}: ${tile.name}`}
              >
                {tile.action.label}
              </button>
            ) : (
              <button type="button" className={actionClass()} disabled>
                {tile.action.label}
              </button>
            )}
          </li>
        );
      })}

      <li className="flex min-w-0 flex-col gap-3">
        <div className="flex min-h-56 flex-1 flex-col items-center justify-center gap-2.5 rounded-card border border-dashed border-border-strong p-4 text-center">
          <span className="flex size-14 items-center justify-center">
            <SignalLoader size="standard" decorative />
          </span>
          <span className="flex flex-col items-center gap-1">
            <span className="text-[15px] font-semibold text-fg">More integrations on the way…</span>
            <span className="type-caption text-fg-secondary">
              {COMING_SOON.join(', ')} and more.
            </span>
          </span>
        </div>
        <button type="button" className={actionClass()} disabled>
          Coming soon
        </button>
      </li>
    </ul>
  );
}
