'use client';

import { useState } from 'react';
import { Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { Field } from '@/shared/components/Field';
import { Input, Select } from '@/shared/components/Input';
import { RetryButton } from '@/shared/components/RetryButton';
import { Skeleton } from '@/shared/components/Skeleton';
import { formatRelativeDate } from '@/shared/utils/format';
import { toast } from '@/shared/utils/toast';
import { isLiveToken } from '../domain/api.domain';
import { useApiTokenActions, useApiTokens } from '../hooks/use-api-tokens';
import type { ApiToken, CreateApiTokenInput, NewApiToken } from '../types/integrations.types';
import { buildTiles, type IntegrationId } from '../domain/tiles.domain';
import type { MeetingConnection } from '../meetings/client';
import { PROVIDERS } from '../meetings/providers';
import {
  useMeetingConnectionActions,
  useMeetingConnections,
  useMeetingSetup,
} from '../meetings/use-meetings';
import { IntegrationGrid } from './IntegrationGrid';
import { IntegrationManageDialog } from './IntegrationManageDialog';
import { AutoImportDialog, useMeetingResultToast } from './meeting-connection-dialogs';
import { Section } from './SettingsSection';

const COPY = {
  tokensTitle: 'Personal access tokens',
  tokensDescription:
    'For your own scripts and tools calling the Resigna API. Treat a token like a password.',
  tokensEmpty: 'No tokens yet',
  tokensEmptyDescription:
    'Create a token to call the Resigna API from a script. Quotes from participants who withdrew consent or from sensitive sources never leave Resigna.',
  loadError: 'Could not load your connections.',
};

const RETURN_TO = '/settings?tab=integrations';

const EXPIRY_OPTIONS = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
  { value: '', label: 'Never' },
];

/** Settings → Integrations: app cards (FigJam, Meet, Zoom, Teams) and personal access tokens. */
export function IntegrationsSettings() {
  useMeetingResultToast();
  const tokens = useApiTokens();
  const actions = useApiTokenActions();
  const connections = useMeetingConnections();
  const setup = useMeetingSetup();
  const meetingActions = useMeetingConnectionActions();
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<NewApiToken | null>(null);
  const [revoking, setRevoking] = useState<ApiToken | null>(null);
  const [managing, setManaging] = useState<IntegrationId | null>(null);
  const [dailyImport, setDailyImport] = useState<MeetingConnection | null>(null);
  const [disconnecting, setDisconnecting] = useState<MeetingConnection | null>(null);
  const [now] = useState(() => Date.now());

  if (tokens.isLoading || connections.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4" role="status">
        <span className="sr-only">Loading your connections</span>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="aspect-square w-full" />
        ))}
      </div>
    );
  }
  if (tokens.isError || connections.isError) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-4">
        <p className="type-body-sm text-fg-secondary">{COPY.loadError}</p>
        <RetryButton
          onClick={() => {
            void tokens.refetch();
            void connections.refetch();
          }}
        />
      </div>
    );
  }

  const live = (tokens.data ?? []).filter((t) => isLiveToken(t, now));
  const plugins = live.filter((t) => t.kind === 'plugin');
  const personal = live.filter((t) => t.kind === 'personal');
  const meetingList = connections.data ?? [];
  const tiles = buildTiles({ plugins, connections: meetingList, setup: setup.data });

  return (
    <div className="flex flex-col gap-10">
      <section aria-label="Apps" className="flex flex-col gap-3">
        <IntegrationGrid tiles={tiles} returnTo={RETURN_TO} onManage={setManaging} />
      </section>

      <IntegrationManageDialog
        id={managing}
        plugins={plugins}
        connections={meetingList}
        returnTo={RETURN_TO}
        onClose={() => setManaging(null)}
        onDailyImport={(c) => {
          setManaging(null);
          setDailyImport(c);
        }}
        onDisconnectMeeting={(c) => {
          setManaging(null);
          setDisconnecting(c);
        }}
        onDisconnectPlugin={(t) => {
          setManaging(null);
          setRevoking(t);
        }}
      />
      <AutoImportDialog
        connection={dailyImport}
        dailyCheck={setup.data?.dailyCheck ?? true}
        onClose={() => setDailyImport(null)}
      />
      <Dialog
        open={!!disconnecting}
        onClose={() => setDisconnecting(null)}
        size="sm"
        title={`Disconnect ${disconnecting ? PROVIDERS[disconnecting.provider].meetingLabel : ''}?`}
        description="Resigna forgets the sign-in and stops any daily import. Sources you already imported stay in their projects."
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDisconnecting(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            leadingIcon={Trash2}
            isLoading={meetingActions.disconnect.isPending}
            loadingText="Disconnecting…"
            onClick={() =>
              disconnecting &&
              meetingActions.disconnect.mutate(disconnecting.id, {
                onSuccess: () => setDisconnecting(null),
              })
            }
          >
            Disconnect
          </Button>
        </div>
      </Dialog>

      <Section
        title={COPY.tokensTitle}
        description={COPY.tokensDescription}
        action={
          <Button
            size="sm"
            variant="secondary"
            leadingIcon={Plus}
            onClick={() => setCreating(true)}
          >
            New token
          </Button>
        }
      >
        {personal.length === 0 ? (
          <EmptyState
            size="compact"
            icon={KeyRound}
            title={COPY.tokensEmpty}
            description={COPY.tokensEmptyDescription}
          />
        ) : (
          <TokenList tokens={personal} onRevoke={setRevoking} revokeLabel="Revoke" />
        )}
      </Section>

      <CreateTokenDialog
        open={creating}
        isPending={actions.create.isPending}
        onClose={() => setCreating(false)}
        onCreate={(input) =>
          actions.create.mutate(input, {
            onSuccess: (token) => {
              setCreating(false);
              setCreated(token);
            },
          })
        }
      />
      <NewTokenDialog token={created} onClose={() => setCreated(null)} />
      <Dialog
        open={!!revoking}
        onClose={() => setRevoking(null)}
        size="sm"
        title={
          revoking?.kind === 'plugin'
            ? `Disconnect ${revoking.name}?`
            : `Revoke “${revoking?.name ?? ''}”?`
        }
        description={
          revoking?.kind === 'plugin'
            ? 'The plugin stops working until you sign in from it again. Nothing in Resigna is deleted.'
            : 'Anything using this token stops working straight away. This can’t be undone.'
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRevoking(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            leadingIcon={Trash2}
            isLoading={actions.revoke.isPending}
            loadingText="Removing…"
            onClick={() =>
              revoking && actions.revoke.mutate(revoking.id, { onSuccess: () => setRevoking(null) })
            }
          >
            {revoking?.kind === 'plugin' ? 'Disconnect' : 'Revoke token'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function TokenList({
  tokens,
  onRevoke,
  revokeLabel,
}: {
  tokens: ApiToken[];
  onRevoke: (token: ApiToken) => void;
  revokeLabel: string;
}) {
  return (
    <ul role="list" className="flex flex-col divide-y divide-border">
      {tokens.map((t) => (
        <li
          key={t.id}
          className="flex min-h-14 items-center justify-between gap-4 px-4 py-3 max-sm:flex-col max-sm:items-start"
        >
          <div className="min-w-0 max-sm:max-w-full">
            <div className="flex flex-wrap items-center gap-2">
              <span className="break-words text-[13px] font-medium text-fg">{t.name}</span>
              <Badge tone={t.scopes.includes('write') ? 'accent' : 'neutral'}>
                {t.scopes.includes('write') ? 'Read and write' : 'Read only'}
              </Badge>
            </div>
            <p className="mt-0.5 break-words text-xs text-fg-secondary">
              <span className="font-mono">{t.prefix}…</span> · created{' '}
              {formatRelativeDate(t.createdAt)} ·{' '}
              {t.lastUsedAt ? `last used ${formatRelativeDate(t.lastUsedAt)}` : 'never used'} ·{' '}
              {t.expiresAt
                ? `expires ${new Date(t.expiresAt).toLocaleDateString()}`
                : 'never expires'}
            </p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            leadingIcon={Trash2}
            onClick={() => onRevoke(t)}
            aria-label={`${revokeLabel} ${t.name}`}
          >
            {revokeLabel}
          </Button>
        </li>
      ))}
    </ul>
  );
}

function CreateTokenDialog({
  open,
  isPending,
  onClose,
  onCreate,
}: {
  open: boolean;
  isPending: boolean;
  onClose: () => void;
  onCreate: (input: CreateApiTokenInput) => void;
}) {
  const [name, setName] = useState('');
  const [access, setAccess] = useState<CreateApiTokenInput['access']>('read');
  const [expiry, setExpiry] = useState('90');
  const [error, setError] = useState<string | undefined>();

  const close = () => {
    setName('');
    setAccess('read');
    setExpiry('90');
    setError(undefined);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="New personal access token"
      description="The token acts as you. It can see only what you can see in Resigna."
      size="md"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) {
            setError('Give the token a name, such as the script that uses it.');
            return;
          }
          onCreate({ name, access, expiresInDays: expiry ? Number(expiry) : null });
        }}
      >
        <Field label="Name" error={error} required>
          <Input
            value={name}
            maxLength={100}
            placeholder="e.g. Weekly export script"
            onChange={(e) => {
              setName(e.target.value);
              setError(undefined);
            }}
          />
        </Field>
        <Field
          label="Access"
          helperText="Write lets it move observations between themes, rename themes and add draft observations."
        >
          <Select
            value={access}
            onChange={(e) => setAccess(e.target.value as CreateApiTokenInput['access'])}
          >
            <option value="read">Read only</option>
            <option value="read_write">Read and write</option>
          </Select>
        </Field>
        <Field label="Expires after">
          <Select value={expiry} onChange={(e) => setExpiry(e.target.value)}>
            {EXPIRY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={close} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isPending} loadingText="Creating…">
            Create token
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Shows a new token once. Resigna keeps only a hash, so it can't be shown again. */
function NewTokenDialog({ token, onClose }: { token: NewApiToken | null; onClose: () => void }) {
  return (
    <Dialog
      open={!!token}
      onClose={onClose}
      title="Copy your new token"
      description="This is the only time it is shown. Store it somewhere safe, such as a password manager or your script’s secret settings."
      size="md"
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Input
            readOnly
            value={token?.token ?? ''}
            aria-label="New token"
            onFocus={(e) => e.currentTarget.select()}
            className="font-mono text-xs"
          />
          <Button
            size="sm"
            variant="secondary"
            leadingIcon={Copy}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(token?.token ?? '');
                toast.success('Token copied');
              } catch {
                toast.error('Could not copy. Select the token and copy it instead.');
              }
            }}
          >
            Copy
          </Button>
        </div>
        <p className="type-caption text-fg-secondary">
          Send it as <span className="font-mono">Authorization: Bearer {token?.prefix}…</span> to{' '}
          <span className="font-mono">/api/v1</span>.
        </p>
        <div className="flex justify-end">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </Dialog>
  );
}
