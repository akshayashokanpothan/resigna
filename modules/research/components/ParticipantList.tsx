'use client';

import Link from 'next/link';
import { MoreHorizontal, Pencil, Trash2 } from '@/shared/icons';
import { ROUTES } from '@/shared/constants/routes';
import { Badge } from '@/shared/components/Badge';
import { IconButton } from '@/shared/components/IconButton';
import { Menu } from '@/shared/components/Menu';
import { CONSENT_META } from '../domain/research.domain';
import type { Participant, ResearchSourceSummary } from '../types/research.types';

interface ParticipantListProps {
  projectId: string;
  participants: Participant[];
  sources: ResearchSourceSummary[];
  onEdit: (participant: Participant) => void;
  onPurge: (participant: Participant) => void;
}

export function ParticipantList({
  projectId,
  participants,
  sources,
  onEdit,
  onPurge,
}: ParticipantListProps) {
  return (
    <ul role="list" aria-label="Participants" className="flex flex-col">
      {participants.map((participant) => {
        const consent = CONSENT_META[participant.consentStatus];
        const count = sources.filter((s) => s.participantId === participant.id).length;
        const attributes = Object.entries(participant.attributes);
        return (
          <li
            key={participant.id}
            className="flex min-h-11 items-center gap-3 border-b border-border px-4 py-1.5"
          >
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-full bg-layer-selected font-mono text-[10px] font-medium text-fg-secondary"
            >
              {participant.label.slice(0, 3)}
            </span>
            <Link
              href={ROUTES.participant(projectId, participant.id)}
              className="shrink-0 rounded-xs font-mono text-[13px] font-medium text-fg hover:text-accent-text focus-ring"
            >
              {participant.label}
            </Link>
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-fg-secondary">
              {attributes.map(([key, value]) => (
                <span key={key}>
                  {key}: <span className="text-fg">{value}</span>
                </span>
              ))}
              {participant.consentNotes && (
                <span className="truncate">{participant.consentNotes}</span>
              )}
            </span>
            <span className="w-16 shrink-0 text-right text-xs text-fg-secondary tabular-nums max-sm:hidden">
              {count} {count === 1 ? 'source' : 'sources'}
            </span>
            <Badge tone={consent.tone} dot className="shrink-0">
              {consent.label}
            </Badge>
            <Menu
              label={`Actions for ${participant.label}`}
              align="end"
              items={[
                {
                  id: 'edit',
                  label: 'Edit',
                  icon: Pencil,
                  onSelect: () => onEdit(participant),
                },
                {
                  id: 'purge',
                  label: 'Delete with all data',
                  icon: Trash2,
                  destructive: true,
                  onSelect: () => onPurge(participant),
                },
              ]}
              trigger={(props) => (
                <IconButton
                  {...props}
                  icon={MoreHorizontal}
                  label={`Actions for ${participant.label}`}
                  tooltipSide="left"
                  size="sm"
                />
              )}
            />
          </li>
        );
      })}
    </ul>
  );
}
