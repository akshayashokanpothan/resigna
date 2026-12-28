'use client';

import { formatIST, istTime, titleInIST, IST_LABEL } from '@/shared/utils/ist';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Video } from '@/shared/icons';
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
  type UpcomingListItem,
} from './client';
import { isMeetingProvider, LOOKBACK_DAYS, PROVIDERS } from './providers';
import {
  useImportMeetings,
  useMeetingConnections,
  useMeetingList,
  useScheduleMeetings,
} from './use-meetings';

const MAX_AT_ONCE = 20;

const OUTCOME_LABEL: Record<MeetingImportResult['outcome'], string> = {
  imported: 'Imported',
  updated: 'Updated',
  unchanged: 'Already up to date',
  failed: 'Failed',
};

function describe(m: MeetingListItem): string {
  const when = `${formatIST(m.startedAt, { day: 'numeric', month: 'short' })}, ${istTime(m.startedAt)} ${IST_LABEL}`;
  const length = m.durationMinutes ? ` · ${m.durationMinutes} min` : '';
  const state =
    m.transcript === 'ready'
      ? ''
      : m.transcript === 'processing'
        ? ' · transcript still being made'
        : ' · no transcript';
  return `${when}${length}${state}`;
}

function describeUpcoming(m: UpcomingListItem): string {
  const when = `${formatIST(m.startsAt, { weekday: 'short', day: 'numeric', month: 'short' })}, ${istTime(m.startsAt)} ${IST_LABEL}`;
  const minutes = Math.round((Date.parse(m.endsAt) - Date.parse(m.startsAt)) / 60_000);
  return `${when} · ${minutes} min`;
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
  const scheduler = useScheduleMeetings(projectId);
  const [selectedUpcoming, setSelectedUpcoming] = useState<Set<string>>(new Set());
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
                <p className="truncate text-sm text-fg">{titleInIST(r.title)}</p>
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

  const items = meetings.data?.meetings ?? [];
  const upcoming = meetings.data?.upcoming ?? [];
  const needsCalendar = meetings.data?.needsCalendar ?? false;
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

  const toggleUpcoming = (id: string, on: boolean) =>
    setSelectedUpcoming((prev) => {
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
    if (selectedUpcoming.size > 0) {
      scheduler.schedule.mutate(
        { connectionId: connection.id, studyId, eventIds: [...selectedUpcoming] },
        { onSuccess: () => setSelectedUpcoming(new Set()) },
      );
    }
    if (selected.size > 0) {
      importer.mutate(
        { connectionId: connection.id, studyId, externalIds: [...selected] },
        { onSuccess: setResults },
      );
    }
  };

  const selectedCount = selected.size + selectedUpcoming.size;
  const onlyUpcoming = selected.size === 0 && selectedUpcoming.size > 0;

  return (
    <div className="flex flex-col gap-4 pt-4">
      {list.length > 1 && (
        <Field label="Account">
          <Select
            value={connection.id}
            onChange={(e) => {
              setChosenConnection(e.target.value);
              setSelected(new Set());
              setSelectedUpcoming(new Set());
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
      ) : (
        <>
          {needsCalendar && (
            <Notification tone="info" title="See your upcoming meetings here">
              <span className="flex flex-col items-start gap-2">
                <span>
                  Sign in to Google once more to let Resigna read your calendar. Then you can pick a
                  meeting that hasn’t happened yet, and it is imported after it ends.
                </span>
                <a
                  href={connectUrl(connection.provider, pathname)}
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                >
                  Share calendar
                </a>
              </span>
            </Notification>
          )}
          {upcoming.length > 0 && (
            <fieldset className="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-card border border-border p-2">
              <legend className="px-1 type-label text-fg-secondary">
                Upcoming · imported after they end
              </legend>
              {upcoming.map((m) => (
                <div
                  key={m.eventId}
                  className="flex items-start justify-between gap-3 rounded-control px-2 py-1.5 hover:bg-layer-hover"
                >
                  <Checkbox
                    label={titleInIST(m.title)}
                    description={describeUpcoming(m)}
                    checked={m.scheduledId !== null || selectedUpcoming.has(m.eventId)}
                    disabled={m.scheduledId !== null}
                    onChange={(e) => toggleUpcoming(m.eventId, e.target.checked)}
                  />
                  {m.scheduledId ? (
                    <span className="flex shrink-0 items-center gap-2">
                      <Badge tone="warning">Scheduled</Badge>
                      <button
                        type="button"
                        className="type-caption text-accent-text hover:underline"
                        onClick={() =>
                          scheduler.cancel.mutate({
                            connectionId: connection.id,
                            scheduledId: m.scheduledId!,
                          })
                        }
                      >
                        Cancel
                      </button>
                    </span>
                  ) : null}
                </div>
              ))}
            </fieldset>
          )}
          {items.length === 0 ? (
            <EmptyState
              size="compact"
              icon={Video}
              title={`No meetings in the last ${LOOKBACK_DAYS} days`}
              description="Meetings appear here once they have been recorded with a transcript."
            />
          ) : (
            <fieldset className="flex max-h-80 flex-col gap-1 overflow-y-auto rounded-card border border-border p-2">
              <legend
                className={upcoming.length > 0 ? 'px-1 type-label text-fg-secondary' : 'sr-only'}
              >
                Past meetings
              </legend>
              {items.map((m) => {
                const ready = m.transcript === 'ready';
                const full = !selected.has(m.externalId) && selected.size >= MAX_AT_ONCE;
                return (
                  <div
                    key={m.externalId}
                    className="flex items-start justify-between gap-3 rounded-control px-2 py-1.5 hover:bg-layer-hover"
                  >
                    <Checkbox
                      label={titleInIST(m.title)}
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
        </>
      )}

      {studyError && !studyId && (
        <p className="type-caption text-danger-text">Choose the study these meetings belong to.</p>
      )}
      <div className="flex items-center justify-between gap-2">
        <p className="type-caption text-fg-secondary">
          {selectedCount
            ? `${selectedCount} selected${selected.size >= MAX_AT_ONCE ? ` (at most ${MAX_AT_ONCE} at once)` : ''}`
            : 'Meetings already in this project are updated, not copied.'}
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose} disabled={importer.isPending}>
            Cancel
          </Button>
          <Button
            onClick={submit}
            disabled={selectedCount === 0}
            isLoading={importer.isPending || scheduler.schedule.isPending}
            loadingText={onlyUpcoming ? 'Scheduling…' : 'Importing…'}
          >
            {onlyUpcoming
              ? selectedUpcoming.size > 1
                ? `Schedule ${selectedUpcoming.size} meetings`
                : 'Schedule import'
              : selected.size > 1
                ? `Import ${selected.size} meetings`
                : 'Import meeting'}
          </Button>
        </div>
      </div>
    </div>
  );
}
