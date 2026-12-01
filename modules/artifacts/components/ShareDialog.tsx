'use client';

import { useState } from 'react';
import { Copy, Link2Off } from 'lucide-react';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Input, Select } from '@/shared/components/Input';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { formatRelativeDate } from '@/shared/utils/format';
import { toast } from '@/shared/utils/toast';
import { useArtifactShareActions, useArtifactShares } from '../hooks/use-artifacts';

const EXPIRY = [
  { value: '', label: 'Never expires' },
  { value: '7', label: 'Expires in 7 days' },
  { value: '30', label: 'Expires in 30 days' },
];

interface ShareDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  artifactId: string;
  userId: string | undefined;
  /** The template's word, e.g. "persona". */
  word: string;
}

/**
 * Read-only links to one artifact (6d, decision P6-7). Off until someone
 * creates a link; each link can be turned off, and can expire.
 */
export function ShareDialog({
  open,
  onClose,
  projectId,
  artifactId,
  userId,
  word,
}: ShareDialogProps) {
  const shares = useArtifactShares(projectId, artifactId, open);
  const actions = useArtifactShareActions(projectId, artifactId, userId);
  const [expiry, setExpiry] = useState('');
  const [now] = useState(() => Date.now());
  const live = (shares.data ?? []).filter(
    (s) => !s.revokedAt && (!s.expiresAt || new Date(s.expiresAt).getTime() > now),
  );
  const urlOf = (token: string) =>
    typeof window === 'undefined'
      ? ROUTES.shared(token)
      : `${window.location.origin}${ROUTES.shared(token)}`;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Share this ${word}`}
      description={`Anyone with a link can read the current version without signing in. Quotes show only where the participant granted consent, and people appear by code.`}
      size="md"
    >
      <div className="flex flex-col gap-4">
        {shares.isLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : live.length === 0 ? (
          <p className="type-body-sm text-fg-secondary">No links yet. Sharing is off.</p>
        ) : (
          <ul role="list" aria-label="Share links" className="flex flex-col gap-3">
            {live.map((s, n) => (
              <li key={s.id} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={urlOf(s.token)}
                    aria-label={`Share link ${n + 1}`}
                    onFocus={(e) => e.currentTarget.select()}
                    className="font-mono text-xs"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    leadingIcon={Copy}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(urlOf(s.token));
                        toast.success('Link copied');
                      } catch {
                        toast.error('Could not copy. Select the link and copy it instead.');
                      }
                    }}
                  >
                    Copy
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    leadingIcon={Link2Off}
                    isLoading={actions.revoke.isPending && actions.revoke.variables === s.id}
                    onClick={() => actions.revoke.mutate(s.id)}
                    aria-label={`Turn off share link ${n + 1}`}
                  >
                    Turn off
                  </Button>
                </div>
                <p className="type-caption text-fg-secondary">
                  Created {formatRelativeDate(s.createdAt)} ·{' '}
                  {s.expiresAt
                    ? `expires ${new Date(s.expiresAt).toLocaleDateString()}`
                    : 'never expires'}
                </p>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2 border-t border-border pt-4">
          <Select
            aria-label="Link expiry"
            value={expiry}
            onChange={(e) => setExpiry(e.target.value)}
            className="w-48"
          >
            {EXPIRY.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
          <Button
            isLoading={actions.create.isPending}
            loadingText="Creating…"
            onClick={() => actions.create.mutate(expiry ? Number(expiry) : null)}
          >
            Create link
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
