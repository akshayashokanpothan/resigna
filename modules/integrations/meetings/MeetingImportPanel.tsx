'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Video } from 'lucide-react';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { Checkbox } from '@/shared/components/Choice';
import { EmptyState } from '@/shared/components/EmptyState';
import { Field } from '@/shared/components/Field';
import { Select } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { RetryButton } from '@/shared/components/RetryButton';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import {
  connectUrl,
  MeetingRequestError,
  type MeetingImportResult,
  type MeetingListItem,
} from './client';
import { isMeetingProvider, LOOKBACK_DAYS, PROVIDERS } from './providers';
import { useImportMeetings, useMeetingConnections, useMeetingList } from './use-meetings';

const MAX_AT_ONCE = 20;

const OUTCOME_LABEL: Record<MeetingImportResult['outcome'], string> = {
  imported: 'Imported',
  updated: 'Updated',
  unchanged: 'Already up to date',
  failed: 'Failed',
};

function describe(m: MeetingListItem): string {
  const when = new Date(m.startedAt).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
  const length = m.durationMinutes ? ` · ${m.durationMinutes} min` : '';
  const state =
    m.transcript === 'ready'
      ? ''
      : m.transcript === 'processing'
        ? ' · transcript still being made'
        : ' · no transcript';
  return `${when}${length}${state}`;
}

/**
 * Add source → From a meeting (7d): pick meetings from a connected Google Meet,
 * Zoom or Teams account; each transcript becomes a source in the chosen study.
 * Importing one again updates its source instead of adding a copy.
 */
export function MeetingImportPanel({
  projectId,
  studyId,
  onClose,
}: {
  projectId: string;
  studyId: string;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const connections = useMeetingConnections();
  const list = (connections.data ?? []).filter((c) => isMeetingProvider(c.provider));
  const [chosenConnection, setChosenConnection] = useState<string | null>(null);
  const connection = list.find((c) => c.id === chosenConnection) ?? list[0] ?? null;
  const meetings = useMeetingList(
    connection?.status === 'active' ? connection.id : null,
    projectId,
  );
  const importer = useImportMeetings(projectId);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [results, setResults] = useState<MeetingImportResult[] | null>(null);
  const [studyError, setStudyError] = useState(false);

  if (connections.isLoading) {
    return (
      <div className="flex flex-col gap-2 pt-4" role="status">
        <span className="sr-only">Loading your meeting accounts</span>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (!connection) {
    return (
      <div className="flex flex-col gap-4 pt-4">
        <EmptyState
          size="compact"
          icon={Video}
          title="Connect a meeting account"
          description="Connect Google Meet, Zoom or Microsoft Teams in Settings, then pick meetings here. Their transcripts come in with speakers and times."
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Link
            href={ROUTES.settingsSection('integrations')}
            className={buttonVariants({ variant: 'primary', size: 'md' })}
          >
            Open Settings
          </Link>
        </div>
      </div>
    );
  }

  if (results) {
    return (
      <div className="flex flex-col gap-4 pt-4">
        <ul
          role="list"
          className="flex flex-col divide-y divide-border rounded-card border border-border"
        >
          {results.map((r) => (
            <li key={r.externalId} className="flex items-start justify-between gap-3 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm text-fg">{r.title}</p>
                {r.error && <p className="type-caption text-danger-text">{r.error}</p>}
              </div>
              <Badge
                tone={
                  r.outcome === 'failed'
                    ? 'danger'
                    : r.outcome === 'unchanged'
                      ? 'neutral'
                      : 'success'
                }
              >
                {OUTCOME_LABEL[r.outcome]}
              </Badge>
            </li>
          ))}
        </ul>
        <p className="type-caption text-fg-secondary">
          Resigna is reading the new transcripts now. Their quotes show up on each source when it’s
          done.
        </p>
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setResults(null);
              setSelected(new Set());
            }}
          >
            Import more
          </Button>
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    );
  }

  const items = meetings.data ?? [];
  const reconnect =
    connection.status === 'needs_reconnect' ||
    (meetings.error instanceof MeetingRequestError && meetings.error.code === 'reconnect');

  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const submit = () => {
    if (!studyId) {
      setStudyError(true);
      return;
    }
    importer.mutate(
      { connectionId: connection.id, studyId, externalIds: [...selected] },
      { onSuccess: setResults },
    );
  };

  return (
    <div className="flex flex-col gap-4 pt-4">
      {list.length > 1 && (
        <Field label="Account">
          <Select
            value={connection.id}
            onChange={(e) => {
              setChosenConnection(e.target.value);
              setSelected(new Set());
            }}
          >
            {list.map((c) => (
              <option key={c.id} value={c.id}>
                {PROVIDERS[c.provider].meetingLabel} · {c.accountEmail ?? c.accountName ?? ''}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {reconnect ? (
        <Notification
          tone="warning"
          title={`Sign in to ${PROVIDERS[connection.provider].meetingLabel} again`}
        >
          <span className="flex flex-col items-start gap-2">
            <span>
              {connection.lastError ?? 'The sign-in has expired or was removed.'} Your imported
              sources are safe.
            </span>
            <a
              href={connectUrl(connection.provider, pathname)}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              Reconnect
            </a>
          </span>
        </Notification>
      ) : meetings.isLoading ? (
        <div className="flex flex-col gap-2" role="status">
          <span className="sr-only">Loading meetings</span>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : meetings.isError ? (
        <div className="flex flex-col items-start gap-3 rounded-card border border-border p-4">
          <p className="type-body-sm text-fg-secondary">{meetings.error.message}</p>
          <RetryButton onClick={() => void meetings.refetch()} />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          size="compact"
          icon={Video}
          title={`No meetings in the last ${LOOKBACK_DAYS} days`}
          description="Meetings appear here once they have been recorded with a transcript."
        />
      ) : (
        <fieldset className="flex max-h-80 flex-col gap-1 overflow-y-auto rounded-card border border-border p-2">
          <legend className="sr-only">Meetings to import</legend>
          {items.map((m) => {
            const ready = m.transcript === 'ready';
            const full = !selected.has(m.externalId) && selected.size >= MAX_AT_ONCE;
            return (
              <div
                key={m.externalId}
                className="flex items-start justify-between gap-3 rounded-control px-2 py-1.5 hover:bg-layer-hover"
              >
                <Checkbox
                  label={m.title}
                  description={describe(m)}
                  checked={selected.has(m.externalId)}
                  disabled={!ready || full}
                  onChange={(e) => toggle(m.externalId, e.target.checked)}
                />
                {m.sourceId && <Badge tone="info">In this project</Badge>}
              </div>
            );
          })}
        </fieldset>
      )}

      {studyError && !studyId && (
        <p className="type-caption text-danger-text">Choose the study these meetings belong to.</p>
      )}
      <div className="flex items-center justify-between gap-2">
        <p className="type-caption text-fg-secondary">
          {selected.size
            ? `${selected.size} selected${selected.size >= MAX_AT_ONCE ? ` (at most ${MAX_AT_ONCE} at once)` : ''}`
            : 'Meetings already in this project are updated, not copied.'}
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose} disabled={importer.isPending}>
            Cancel
          </Button>
          <Button
            onClick={submit}
            disabled={selected.size === 0}
            isLoading={importer.isPending}
            loadingText="Importing…"
          >
            {selected.size > 1 ? `Import ${selected.size} meetings` : 'Import meeting'}
          </Button>
        </div>
      </div>
    </div>
  );
}
