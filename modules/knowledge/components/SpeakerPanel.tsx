'use client';

import { Select } from '@/shared/components/Input';
import { useUpdateSpeaker } from '../hooks/use-knowledge';
import type { SourceSpeaker } from '../types/knowledge.types';

interface SpeakerPanelProps {
  projectId: string;
  sourceId: string;
  speakers: SourceSpeaker[];
  participants: { id: string; label: string }[];
  readOnly?: boolean;
}

const RESEARCHER = '__researcher__';

/** Who each speaker in the transcript is. Mapping a speaker attributes their evidence. */
export function SpeakerPanel({
  projectId,
  sourceId,
  speakers,
  participants,
  readOnly,
}: SpeakerPanelProps) {
  const update = useUpdateSpeaker(projectId, sourceId);
  if (speakers.length === 0) {
    return (
      <p className="type-body-sm text-fg-secondary">
        No speakers found. Lines like “P04: …” or “Interviewer: …” are read as speaker turns.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-3" aria-label="Speakers">
      {speakers.map((s) => {
        const value = s.isResearcher ? RESEARCHER : (s.participantId ?? '');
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
                update.mutate({
                  speaker: s.speaker,
                  participantId: v && v !== RESEARCHER ? v : null,
                  isResearcher: v === RESEARCHER,
                });
              }}
            >
              <option value="">Not linked</option>
              <option value={RESEARCHER}>Researcher (not a participant)</option>
              {participants.map((p) => (
                <option key={p.id} value={p.id}>
                  Participant {p.label}
                </option>
              ))}
            </Select>
          </li>
        );
      })}
    </ul>
  );
}
