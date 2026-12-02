'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CalendarClock, RefreshCw, Trash2, Video } from 'lucide-react';
import { useProjects } from '@/modules/projects';
import { useStudies } from '@/modules/research';
import { useFirstWorkspace } from '@/modules/workspace';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { Field } from '@/shared/components/Field';
import { Input, Select } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { Skeleton } from '@/shared/components/Skeleton';
import { cn } from '@/shared/utils/cn';
import { formatRelativeDate } from '@/shared/utils/format';
import { toast } from '@/shared/utils/toast';
import { connectUrl, type MeetingConnection } from '../meetings/client';
import { MEETING_PROVIDERS, PROVIDERS, type MeetingProvider } from '../meetings/providers';
import {
  useMeetingConnectionActions,
  useMeetingConnections,
  useMeetingSetup,
} from '../meetings/use-meetings';
import { Section } from './SettingsSection';

const RETURN_TO = '/settings?tab=integrations';

/** What the person sees after coming back from Google, Zoom or Microsoft. */
const RESULT_MESSAGES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  connected_google: { tone: 'success', text: 'Google Meet connected' },
  connected_zoom: { tone: 'success', text: 'Zoom connected' },
  connected_microsoft: { tone: 'success', text: 'Microsoft Teams connected' },
  declined: { tone: 'error', text: 'Access wasn’t allowed, so nothing was connected.' },
  failed: { tone: 'error', text: 'Could not connect the account. Please try again.' },
  not_configured: {
    tone: 'error',
    text: 'This meeting app isn’t set up on Resigna yet. Ask your admin to add its app keys.',
  },
};

/** Shows the result of a sign-in once, then takes it out of the address. */
export function useMeetingResultToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const result = params.get('meetings');
  useEffect(() => {
    if (!result) return;
    const message = RESULT_MESSAGES[result];
    if (message?.tone === 'success') toast.success(message.text);
    else if (message) toast.error(message.text);
    const next = new URLSearchParams(params.toString());
    next.delete('meetings');
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [result, params, router, pathname]);
}

function accountLabel(c: MeetingConnection): string {
  return c.accountEmail ?? c.accountName ?? PROVIDERS[c.provider].label;
}

/** Settings → Integrations: meeting accounts whose transcripts can become sources (7d). */
export function MeetingConnectionsSettings() {
  useMeetingResultToast();
  const connections = useMeetingConnections();
  const setup = useMeetingSetup();
  const actions = useMeetingConnectionActions();
  const [disconnecting, setDisconnecting] = useState<MeetingConnection | null>(null);
  const [autoFor, setAutoFor] = useState<MeetingConnection | null>(null);

  const list = connections.data ?? [];
  const configured = setup.data?.providers;

  return (
    <Section
      title="Meeting recordings"
      description="Connect Google Meet, Zoom or Microsoft Teams to bring interview transcripts in as sources. Only you can use a connection, and Resigna only reads transcripts."
    >
      {connections.isLoading ? (
        <div className="p-4" role="status">
          <span className="sr-only">Loading your meeting accounts</span>
          <Skeleton className="h-12 w-full" />
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          size="compact"
          icon={Video}
          title="No meeting accounts yet"
          description="Connect one below. Then use Add source → From a meeting in any project, or turn on a daily import."
        />
      ) : (
        <ul role="list" className="flex flex-col divide-y divide-border">
          {list.map((c) => (
            <li
              key={c.id}
              className="flex min-h-14 items-center justify-between gap-4 px-4 py-3 max-sm:flex-col max-sm:items-start"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-medium text-fg">
                    {PROVIDERS[c.provider].meetingLabel}
                  </span>
                  {c.status === 'active' ? (
                    <Badge tone="success">Connected</Badge>
                  ) : (
                    <Badge tone="warning">Needs a new sign-in</Badge>
                  )}
                  {c.autoProjectId && <Badge tone="accent">Daily import on</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-fg-secondary">
                  {accountLabel(c)} · connected {formatRelativeDate(c.createdAt)}
                  {c.lastCheckedAt ? ` · checked ${formatRelativeDate(c.lastCheckedAt)}` : ''}
                </p>
                {c.status === 'needs_reconnect' && c.lastError && (
                  <p className="mt-0.5 text-xs text-warning-text">{c.lastError}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {c.status === 'needs_reconnect' && (
                  <a
                    href={connectUrl(c.provider, RETURN_TO)}
                    className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                  >
                    <RefreshCw aria-hidden="true" />
                    Reconnect
                  </a>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={CalendarClock}
                  onClick={() => setAutoFor(c)}
                  aria-label={`Daily import for ${accountLabel(c)}`}
                >
                  Daily import
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={Trash2}
                  onClick={() => setDisconnecting(c)}
                  aria-label={`Disconnect ${accountLabel(c)}`}
                >
                  Disconnect
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
        {MEETING_PROVIDERS.map((p) => (
          <ConnectButton key={p} provider={p} configured={configured?.[p]} />
        ))}
        {configured && MEETING_PROVIDERS.every((p) => !configured[p]) && (
          <p className="type-caption text-fg-secondary">
            Meeting apps aren’t set up on this Resigna server yet.
          </p>
        )}
      </div>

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
            isLoading={actions.disconnect.isPending}
            loadingText="Disconnecting…"
            onClick={() =>
              disconnecting &&
              actions.disconnect.mutate(disconnecting.id, {
                onSuccess: () => setDisconnecting(null),
              })
            }
          >
            Disconnect
          </Button>
        </div>
      </Dialog>

      <AutoImportDialog
        connection={autoFor}
        dailyCheck={setup.data?.dailyCheck ?? true}
        onClose={() => setAutoFor(null)}
      />
    </Section>
  );
}

function ConnectButton({
  provider,
  configured,
}: {
  provider: MeetingProvider;
  configured: boolean | undefined;
}) {
  const label = `Connect ${PROVIDERS[provider].meetingLabel}`;
  if (configured === false) {
    return (
      <span
        className={cn(
          buttonVariants({ variant: 'secondary', size: 'sm' }),
          'pointer-events-none opacity-60',
        )}
        aria-disabled="true"
        title="Not set up on this server yet"
      >
        {label} · not set up yet
      </span>
    );
  }
  return (
    <a
      href={connectUrl(provider, RETURN_TO)}
      className={buttonVariants({ variant: 'secondary', size: 'sm' })}
      aria-busy={configured === undefined ? true : undefined}
    >
      {label}
    </a>
  );
}

function AutoImportDialog({
  connection,
  dailyCheck,
  onClose,
}: {
  connection: MeetingConnection | null;
  dailyCheck: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={!!connection}
      onClose={onClose}
      size="md"
      title="Daily import"
      description="Once a day, Resigna brings new meetings with a finished transcript into the project you choose. Meetings already imported are skipped."
    >
      {connection && (
        <AutoImportForm
          key={connection.id}
          connection={connection}
          dailyCheck={dailyCheck}
          onClose={onClose}
        />
      )}
    </Dialog>
  );
}

function AutoImportForm({
  connection,
  dailyCheck,
  onClose,
}: {
  connection: MeetingConnection;
  dailyCheck: boolean;
  onClose: () => void;
}) {
  const { workspace } = useFirstWorkspace();
  const projects = useProjects(workspace?.id);
  const actions = useMeetingConnectionActions();
  const [projectId, setProjectId] = useState(connection.autoProjectId ?? '');
  const [studyId, setStudyId] = useState(connection.autoStudyId ?? '');
  const [filter, setFilter] = useState(connection.autoTitleFilter ?? '');

  const save = (on: boolean) =>
    actions.saveAutoImport.mutate(
      {
        id: connection.id,
        settings: on
          ? {
              autoProjectId: projectId || null,
              autoStudyId: studyId || null,
              autoTitleFilter: filter,
            }
          : { autoProjectId: null, autoStudyId: null, autoTitleFilter: null },
      },
      { onSuccess: onClose },
    );

  const active = (projects.data ?? []).filter((p) => p.status === 'active');

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(true);
      }}
    >
      {!dailyCheck && (
        <Notification tone="warning" title="The daily check isn’t switched on yet">
          Your choice is saved now and starts working once the server’s daily check is set up. Until
          then, import meetings from Add source → From a meeting.
        </Notification>
      )}
      <Field label="Project" required>
        <Select
          value={projectId}
          onChange={(e) => {
            setProjectId(e.target.value);
            setStudyId('');
          }}
        >
          <option value="">Choose a project</option>
          {active.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      {projectId && <StudyField projectId={projectId} value={studyId} onChange={setStudyId} />}
      <Field
        label="Only meetings whose title contains"
        helperText="Optional, for example “Interview”. Leave empty to import every meeting with a transcript."
      >
        <Input value={filter} maxLength={200} onChange={(e) => setFilter(e.target.value)} />
      </Field>
      <div className="flex justify-between gap-2">
        {connection.autoProjectId ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => save(false)}
            disabled={actions.saveAutoImport.isPending}
          >
            Turn off
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={!projectId}
            isLoading={actions.saveAutoImport.isPending}
            loadingText="Saving…"
          >
            Save
          </Button>
        </div>
      </div>
    </form>
  );
}

function StudyField({
  projectId,
  value,
  onChange,
}: {
  projectId: string;
  value: string;
  onChange: (id: string) => void;
}) {
  const studies = useStudies(projectId);
  return (
    <Field label="Study" helperText="Leave on the first study, or choose one.">
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">The project’s first study</option>
        {(studies.data ?? []).map((s) => (
          <option key={s.id} value={s.id}>
            {s.title}
          </option>
        ))}
      </Select>
    </Field>
  );
}
