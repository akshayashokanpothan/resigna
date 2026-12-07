'use client';

import { useState } from 'react';
import { Copy, Link2Off } from 'lucide-react';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Input, Select } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { Skeleton } from '@/shared/components/Skeleton';
import { formatRelativeDate } from '@/shared/utils/format';
import { toast } from '@/shared/utils/toast';
import { publicPath } from '../domain/findings.domain';
import { useFindingsShareActions, useFindingsShares } from '../hooks/use-findings';

const EXPIRY = [
  { value: '', label: 'Never expires' },
  { value: '7', label: 'Expires in 7 days' },
  { value: '30', label: 'Expires in 30 days' },
];

interface ShareFindingsDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  pageId: string;
}

/**
 * Public links to a published Findings page. The link is shown once, when it is
 * made: only a one-way hash of it is stored. Anyone with it reads the page
 * without signing in; each link can have a passcode, can expire, and can be
 * turned off at once.
 */
export function ShareFindingsDialog({
  open,
  onClose,
  projectId,
  pageId,
}: ShareFindingsDialogProps) {
  const shares = useFindingsShares(projectId, pageId, open);
  const actions = useFindingsShareActions(projectId, pageId);
  const [expiry, setExpiry] = useState('');
  const [passcode, setPasscode] = useState('');
  const [fresh, setFresh] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const live = (shares.data ?? []).filter(
    (s) => !s.revokedAt && (!s.expiresAt || new Date(s.expiresAt).getTime() > now),
  );
  const urlOf = (token: string) => `${window.location.origin}${publicPath(token)}`;
  const passcodeBad = passcode.length > 0 && passcode.length < 4;

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy. Select the link and copy it instead.');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        setFresh(null);
        onClose();
      }}
      title="Share this Findings page"
      description="Anyone with a link can read the published page without signing in. Quotes show only where the participant agreed, and people appear by code."
      size="md"
    >
      <div className="flex flex-col gap-4">
        {fresh && (
          <Notification tone="success" title="Your new link">
            <div className="mt-2 flex items-center gap-2">
              <Input
                readOnly
                value={urlOf(fresh)}
                aria-label="New share link"
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-xs"
              />
              <Button
                size="sm"
                variant="secondary"
                leadingIcon={Copy}
                onClick={() => void copy(urlOf(fresh))}
              >
                Copy
              </Button>
            </div>
            <p className="mt-2 type-caption">
              Copy it now. For safety Resigna keeps only a fingerprint of the link, so it cannot be
              shown again. Make a new link if you lose it.
            </p>
          </Notification>
        )}

        {shares.isLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : live.length === 0 ? (
          <p className="type-body-sm text-fg-secondary">No links yet. Sharing is off.</p>
        ) : (
          <ul role="list" aria-label="Share links" className="flex flex-col gap-2">
            {live.map((s) => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-3 rounded-control border border-border px-3 py-2"
              >
                <p className="type-caption text-fg-secondary">
                  Created {formatRelativeDate(s.createdAt)} ·{' '}
                  {s.expiresAt
                    ? `expires ${new Date(s.expiresAt).toLocaleDateString()}`
                    : 'never expires'}
                  {s.hasPasscode ? ' · passcode' : ''}
                </p>
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={Link2Off}
                  isLoading={actions.revoke.isPending && actions.revoke.variables === s.id}
                  onClick={() => actions.revoke.mutate(s.id)}
                  aria-label={`Turn off the link created ${formatRelativeDate(s.createdAt)}`}
                >
                  Turn off
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-col gap-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-start gap-3">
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
            <Field
              label="Passcode"
              hideLabel
              optional
              error={passcodeBad ? 'Use at least 4 characters.' : undefined}
            >
              <Input
                type="text"
                autoComplete="off"
                placeholder="Passcode (optional)"
                value={passcode}
                maxLength={100}
                onChange={(e) => setPasscode(e.target.value)}
                className="w-48"
              />
            </Field>
          </div>
          <div>
            <Button
              disabled={passcodeBad}
              isLoading={actions.create.isPending}
              loadingText="Creating…"
              onClick={() =>
                actions.create.mutate(
                  { expiresInDays: expiry ? Number(expiry) : null, passcode: passcode || null },
                  {
                    onSuccess: (token) => {
                      setFresh(token);
                      setPasscode('');
                    },
                  },
                )
              }
            >
              Create link
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
