'use client';

import { Sparkles } from '@/shared/icons';
import { useProjectPeople } from '../hooks/use-collaboration';
import { colorForUser, initials, personName } from '../domain/people';

interface AuthorChipProps {
  projectId: string;
  createdBy: string | null | undefined;
  /** 'ai' items show who ran the AI. */
  origin?: string | null;
  /** What they did: "saved this quote", "wrote this". Optional. */
  verb?: string;
}

/** A small "who made this" chip: coloured initials, the name, and an AI marker when the AI wrote it. */
export function AuthorChip({ projectId, createdBy, origin, verb }: AuthorChipProps) {
  const { people, me } = useProjectPeople(projectId);
  if (!createdBy && origin !== 'ai') return null;
  const color = colorForUser(createdBy, people);
  const name = createdBy ? (createdBy === me ? 'You' : personName(createdBy, people)) : 'AI';
  return (
    <span className="inline-flex items-center gap-1.5 type-caption text-fg-secondary">
      <span
        aria-hidden="true"
        style={{ backgroundColor: color }}
        className="inline-flex size-4 items-center justify-center rounded-full text-[9px] font-semibold text-black"
      >
        {createdBy ? initials(personName(createdBy, people)).slice(0, 2) : <Sparkles size={9} />}
      </span>
      <span className="text-fg">{name}</span>
      {origin === 'ai' && createdBy && (
        <span className="inline-flex items-center gap-0.5">
          <Sparkles size={10} aria-hidden="true" /> AI
        </span>
      )}
      {verb && <span>{verb}</span>}
    </span>
  );
}

/** The coloured left edge for an item card. */
export function authorEdge(color: string): React.CSSProperties {
  return { borderLeftColor: color, borderLeftWidth: 3 };
}
