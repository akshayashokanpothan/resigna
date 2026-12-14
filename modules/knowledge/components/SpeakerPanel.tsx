'use client';

import { useState } from 'react';
import { Button } from '@/shared/components/Button';
import { Switch } from '@/shared/components/Choice';
import { Input, Select } from '@/shared/components/Input';
import { toast } from '@/shared/utils/toast';
import { useUpdateSpeaker } from '../hooks/use-knowledge';
import { matchTeamSpeaker, type TeamResearcher } from '../domain/knowledge.domain';
import type { SourceSpeaker } from '../types/knowledge.types';

interface SpeakerPanelProps {
  projectId: string;
  sourceId: string;
  speakers: SourceSpeaker[];
  participants: { id: string; label: string }[];
  /** Teammates who can be a researcher speaker (editors and above). */
  team?: TeamResearcher[];
  /** The signed-in person, shown as "(you)". */
  currentUserId?: string | null;
  readOnly?: boolean;
}

const RESEARCHER = '__researcher__';
const ADD = '__add__';
const USER = 'user:';
const NAME = 'name:';

/** Who each speaker in the transcript is. Mapping a speaker attributes their evidence. */
export function SpeakerPanel({
  projectId,
  sourceId,
  speakers,
  participants,
  team = [],
  currentUserId = null,
  readOnly,
}: SpeakerPanelProps) {
  const update = useUpdateSpeaker(projectId, sourceId);
  const [adding, setAdding] = useState<string | null>(null);
  if (speakers.length === 0) {
    return (
      <p className="type-body-sm text-fg-secondary">
        No speakers found. Lines like “P04: …” or “Interviewer: …” are read as speaker turns.
      </p>
    );
  }

  const teamName = (t: TeamResearcher) =>
    `${t.name || t.email}${t.userId === currentUserId ? ' (you)' : ''}`;

  const link = (speaker: string, v: string, label?: string) => {
    update.mutate({
      speaker,
      participantId: v && v !== RESEARCHER && !v.startsWith(USER) && !v.startsWith(NAME) ? v : null,
      isResearcher: v === RESEARCHER || v.startsWith(USER) || v.startsWith(NAME),
      researcherUserId: v.startsWith(USER) ? v.slice(USER.length) : null,
      researcherName: v.startsWith(NAME) ? (label ?? v.slice(NAME.length)) : null,
    });
  };

  // Speakers nobody has linked yet whose label matches exactly one teammate.
  const matches = speakers
    .filter((s) => !s.isResearcher && !s.participantId)
    .map((s) => ({ speaker: s.speaker, who: matchTeamSpeaker(s.speaker, team) }))
    .filter((m): m is { speaker: string; who: TeamResearcher } => !!m.who);

  return (
    <div className="flex flex-col gap-3">
      {!readOnly && matches.length > 1 && (
        <Button
          size="sm"
          variant="secondary"
          className="self-start"
          disabled={update.isPending}
          onClick={() => matches.forEach((m) => link(m.speaker, `${USER}${m.who.userId}`))}
        >
          Link all {matches.length} matches to your team
        </Button>
      )}
      <ul className="flex flex-col gap-3" aria-label="Speakers">
        {speakers.map((s) => {
          const named = s.researcherUserId
            ? `${USER}${s.researcherUserId}`
            : s.researcherName
              ? `${NAME}${s.researcherName}`
              : null;
          const value = named ?? (s.isResearcher ? RESEARCHER : (s.participantId ?? ''));
          const match = matches.find((m) => m.speaker === s.speaker)?.who;
          const knownName = s.researcherName && value === named;
          return (
            <li key={s.speaker} className="flex flex-col gap-1">
              <label
                htmlFor={`speaker-${s.speaker}`}
                className="flex items-baseline justify-between gap-2"
              >
                <span className="truncate font-mono text-sm text-fg">{s.speaker}</span>
                <span className="shrink-0 type-caption text-fg-secondary">
                  {s.segmentCount} {s.segmentCount === 1 ? 'turn' : 'turns'}
                </span>
              </label>
              <Select
                id={`speaker-${s.speaker}`}
                value={value}
                disabled={readOnly || update.isPending}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === ADD) setAdding(s.speaker);
                  else link(s.speaker, v);
                }}
              >
                <option value="">Not linked</option>
                {team.length > 0 && (
                  <optgroup label="Researchers on your team">
                    {team.map((t) => (
                      <option key={t.userId} value={`${USER}${t.userId}`}>
                        {teamName(t)}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Other">
                  <option value={RESEARCHER}>Researcher (not named)</option>
                  {knownName && <option value={named!}>{s.researcherName} (researcher)</option>}
                  {!readOnly && <option value={ADD}>+ Add someone else as researcher…</option>}
                </optgroup>
                {participants.length > 0 && (
                  <optgroup label="Participants">
                    {participants.map((p) => (
                      <option key={p.id} value={p.id}>
                        Participant {p.label}
                      </option>
                    ))}
                  </optgroup>
                )}
              </Select>
              {!readOnly && match && !named && (
                <div className="flex items-center justify-between gap-2 rounded-control border border-accent/40 bg-accent-subtle px-2.5 py-1.5 text-xs text-fg">
                  <span>
                    Looks like <span className="font-medium">{match.name || match.email}</span>, a
                    researcher on your team.
                  </span>
                  <Button
                    size="sm"
                    disabled={update.isPending}
                    onClick={() => link(s.speaker, `${USER}${match.userId}`)}
                  >
                    Link
                  </Button>
                </div>
              )}
              {adding === s.speaker && (
                <AddResearcher
                  projectId={projectId}
                  initialName={s.speaker}
                  onCancel={() => setAdding(null)}
                  onAdded={(name) => {
                    link(s.speaker, `${NAME}${name}`, name);
                    setAdding(null);
                  }}
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Someone not on the team: a name for this transcript, plus an optional project invite. */
function AddResearcher({
  projectId,
  initialName,
  onCancel,
  onAdded,
}: {
  projectId: string;
  initialName: string;
  onCancel: () => void;
  onAdded: (name: string) => void;
}) {
  const [name, setName] = useState(/^speaker \d+$/i.test(initialName) ? '' : initialName);
  const [email, setEmail] = useState('');
  const [invite, setInvite] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const clean = name.trim();
    if (!clean) return;
    setBusy(true);
    if (invite && email.trim()) {
      try {
        const res = await fetch(`/api/projects/${projectId}/guests`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), role: 'editor', period: { kind: 'none' } }),
        });
        if (res.ok) toast.success(`Invited ${email.trim()} to this project as an editor`);
        else {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          toast.error(data.error ?? 'Could not send the invite. The name was still added.');
        }
      } catch {
        toast.error('Could not send the invite. The name was still added.');
      }
    }
    setBusy(false);
    onAdded(clean);
  };

  return (
    <div
      className="mt-1 flex flex-col gap-2 rounded-card border border-border bg-surface p-3"
      data-testid="add-researcher"
    >
      <p className="text-sm font-medium text-fg">Add as researcher</p>
      <p className="type-caption text-fg-secondary">
        Not on your team yet? Add their name for this transcript.
      </p>
      <label className="flex flex-col gap-1 type-caption text-fg-secondary">
        Name
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 type-caption text-fg-secondary">
        Email (optional)
        <Input
          type="email"
          value={email}
          placeholder="name@company.com"
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <Switch
        label="Invite to this project as an editor"
        description="Needs an email. Off: just a name label on this transcript."
        checked={invite}
        disabled={!email.trim()}
        onCheckedChange={setInvite}
      />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" disabled={!name.trim() || busy} isLoading={busy} onClick={submit}>
          Add as researcher
        </Button>
      </div>
    </div>
  );
}
