'use client';

import {
  formatIST,
  istTime,
  toISTInputValue,
  fromISTInputValue,
  IST_LABEL,
  IST_ZONE,
} from '@/shared/utils/ist';
import { useState } from 'react';
import Link from 'next/link';
import { CalendarPlus, Video } from 'lucide-react';
import { useParticipants } from '@/modules/research/hooks/use-research';
import type { Study } from '@/modules/research/types/research.types';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Field } from '@/shared/components/Field';
import { Input, Select, Textarea } from '@/shared/components/Input';
import { DateTimeInput } from '@/shared/components/DateTimeInput';
import { Notification } from '@/shared/components/Notification';
import { toast } from '@/shared/utils/toast';
import { defaultConsentNote } from '../domain/session';
import {
  ScheduleError,
  useCancelSession,
  useMarkSessionDone,
  useRescheduleSession,
  useScheduleSession,
  useSessions,
} from '../hooks/use-sessions';
import type { SessionInput, StudySession } from '../types/scheduling.types';

/** An ISO instant as the value a datetime-local input wants (in the browser's time zone). */
function toLocalValue(iso: string): string {
  return toISTInputValue(iso);
}

function when(s: StudySession): string {
  const start = new Date(s.startsAt);
  const day = formatIST(start, { weekday: 'short', day: 'numeric', month: 'short' });
  const time = `${istTime(start)} ${IST_LABEL}`;
  const minutes = Math.round((new Date(s.endsAt).getTime() - start.getTime()) / 60_000);
  return `${day}, ${time} · ${minutes} min`;
}

interface FormState {
  title: string;
  startsAt: string;
  durationMinutes: number;
  inviteeEmail: string;
  inviteeName: string;
  participantId: string;
  consentNote: string;
}

function blank(study: Study, minutes: number): FormState {
  return {
    title: `${study.title}: research session`,
    startsAt: '',
    durationMinutes: minutes,
    inviteeEmail: '',
    inviteeName: '',
    participantId: '',
    consentNote: defaultConsentNote(study.title),
  };
}

/** Schedule research sessions for a study: a Google Calendar event with a Meet link and the consent wording. */
export function SessionScheduler({
  projectId,
  study,
  readOnly = false,
  sessionMinutes = 45,
  prefill,
  onScheduled,
}: {
  projectId: string;
  study: Study;
  readOnly?: boolean;
  sessionMinutes?: number;
  /** Opens the form with this person filled in. A new `key` opens it again. */
  prefill?: { key: string; name: string; email: string } | null;
  /** Called with the invitee's email after a new session is saved. */
  onScheduled?: (inviteeEmail: string) => void;
}) {
  const sessions = useSessions(projectId, study.id);
  const participants = useParticipants(projectId);
  const schedule = useScheduleSession(projectId, study.id);
  const reschedule = useRescheduleSession(projectId, study.id);
  const cancel = useCancelSession(projectId, study.id);
  const done = useMarkSessionDone(projectId, study.id);
  const [form, setForm] = useState<FormState | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<ScheduleError | null>(null);
  const [now] = useState(() => Date.now());
  const [usedPrefill, setUsedPrefill] = useState<string | null>(null);
  if (prefill && prefill.key !== usedPrefill) {
    setUsedPrefill(prefill.key);
    setEditing(null);
    setError(null);
    setForm({
      ...blank(study, sessionMinutes),
      inviteeName: prefill.name,
      inviteeEmail: prefill.email,
    });
  }

  const list = (sessions.data ?? []).filter((s) => s.status !== 'cancelled');
  const cancelled = (sessions.data ?? []).filter((s) => s.status === 'cancelled').length;
  const busy = schedule.isPending || reschedule.isPending;

  const open = (s?: StudySession) => {
    setError(null);
    if (!s) {
      setEditing(null);
      setForm(blank(study, sessionMinutes));
      return;
    }
    setEditing(s.id);
    setForm({
      title: s.title,
      startsAt: toLocalValue(s.startsAt),
      durationMinutes: Math.round(
        (new Date(s.endsAt).getTime() - new Date(s.startsAt).getTime()) / 60_000,
      ),
      inviteeEmail: s.inviteeEmail,
      inviteeName: s.inviteeName ?? '',
      participantId: s.participantId ?? '',
      consentNote: s.consentNote,
    });
  };

  const submit = async () => {
    if (!form) return;
    const input: SessionInput = {
      title: form.title,
      startsAt: form.startsAt ? (fromISTInputValue(form.startsAt) ?? '') : '',
      durationMinutes: form.durationMinutes,
      timeZone: IST_ZONE,
      inviteeEmail: form.inviteeEmail,
      inviteeName: form.inviteeName || null,
      participantId: form.participantId || null,
      consentNote: form.consentNote,
    };
    setError(null);
    try {
      if (editing) await reschedule.mutateAsync({ id: editing, input });
      else {
        await schedule.mutateAsync(input);
        onScheduled?.(input.inviteeEmail);
      }
      toast.success(
        editing
          ? 'Session moved. Google emailed the update.'
          : 'Session scheduled. Google emailed the invite.',
      );
      setForm(null);
      setEditing(null);
    } catch (e) {
      setError(
        e instanceof ScheduleError
          ? e
          : new ScheduleError('Something went wrong. Please try again.', null),
      );
    }
  };

  const set = (patch: Partial<FormState>) => setForm((f) => (f ? { ...f, ...patch } : f));

  return (
    <section aria-labelledby="study-sessions" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="study-sessions" className="text-[13px] font-medium text-fg">
          Sessions
          <span className="ml-2 font-mono text-xs font-normal text-fg-secondary">
            {sessions.data ? list.length : ''}
          </span>
        </h2>
        {!readOnly && !form && (
          <Button size="sm" variant="secondary" leadingIcon={CalendarPlus} onClick={() => open()}>
            Schedule session
          </Button>
        )}
      </div>

      {list.length === 0 && !form && (
        <p className="type-body-sm text-fg-secondary">
          No sessions yet. Schedule one and Resigna adds a Google Meet link and emails the invite
          with your consent wording.
        </p>
      )}

      {list.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface">
          {list.map((s) => {
            const past = new Date(s.endsAt).getTime() < now;
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-fg">{s.title}</p>
                  <p className="type-body-sm text-fg-secondary">
                    {when(s)} · {s.inviteeName || s.inviteeEmail}
                  </p>
                </div>
                {s.status === 'done' ? (
                  <Badge>Done</Badge>
                ) : (
                  <Badge>{past ? 'Time passed' : 'Scheduled'}</Badge>
                )}
                {s.meetUrl && s.status === 'scheduled' && (
                  <a
                    href={s.meetUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm text-accent-text hover:underline"
                  >
                    <Video size={14} aria-hidden /> Join
                  </a>
                )}
                {!readOnly && s.status === 'scheduled' && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => open(s)}>
                      Reschedule
                    </Button>
                    {past && (
                      <Button
                        size="sm"
                        variant="ghost"
                        isLoading={done.isPending}
                        onClick={() => done.mutate({ id: s.id, sourceId: null })}
                      >
                        Mark done
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      isLoading={cancel.isPending && cancel.variables === s.id}
                      onClick={() =>
                        cancel.mutate(s.id, {
                          onSuccess: () =>
                            toast.success('Session cancelled. Google told the guest.'),
                          onError: (e) => toast.error('Could not cancel the session.', e),
                        })
                      }
                    >
                      Cancel
                    </Button>
                  </div>
                )}
                {s.status === 'done' && (
                  <p className="basis-full type-body-sm text-fg-secondary">
                    {s.sourceId
                      ? 'Recording imported as a source below.'
                      : 'Import the recording with Add source → From a meeting.'}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {cancelled > 0 && (
        <p className="type-body-sm text-fg-secondary">{cancelled} cancelled, hidden.</p>
      )}

      {form && (
        <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
          {error && (
            <Notification
              tone="warning"
              title={
                error.code === 'not_connected' || error.code === 'needs_calendar'
                  ? 'Google Calendar is not connected'
                  : 'Could not schedule'
              }
              action={
                error.code === 'not_connected' || error.code === 'needs_calendar' ? (
                  <Link
                    href="/settings?tab=integrations"
                    className="text-sm text-accent-text hover:underline"
                  >
                    Open Integrations
                  </Link>
                ) : undefined
              }
            >
              {error.message}
            </Notification>
          )}
          <Field label="Title" id="session-title">
            <Input value={form.title} onChange={(e) => set({ title: e.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date and time (IST)" id="session-start">
              <DateTimeInput
                value={form.startsAt}
                onChange={(e) => set({ startsAt: e.target.value })}
              />
            </Field>
            <Field label="Length (minutes)" id="session-length">
              <Input
                type="number"
                min={10}
                max={480}
                value={form.durationMinutes}
                onChange={(e) => set({ durationMinutes: Number(e.target.value) })}
              />
            </Field>
            <Field
              label="Participant’s email"
              id="session-email"
              helperText="Google sends the invite here."
            >
              <Input
                type="email"
                value={form.inviteeEmail}
                onChange={(e) => set({ inviteeEmail: e.target.value })}
              />
            </Field>
            <Field label="Name" id="session-name" optional>
              <Input
                value={form.inviteeName}
                onChange={(e) => set({ inviteeName: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Link to a participant" id="session-participant" optional>
            <Select
              value={form.participantId}
              onChange={(e) => set({ participantId: e.target.value })}
            >
              <option value="">Not linked</option>
              {(participants.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Consent wording in the invite"
            id="session-consent"
            helperText="This text goes in the calendar invite, so the participant sees it before they join."
          >
            <Textarea
              rows={4}
              value={form.consentNote}
              onChange={(e) => set({ consentNote: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setForm(null)} disabled={busy}>
              Close
            </Button>
            <Button onClick={submit} isLoading={busy}>
              {editing ? 'Move session' : 'Send invite'}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
