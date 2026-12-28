'use client';

import { ExternalLink, Ticket } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { STAGE_LABEL } from '../domain/ticket';
import { useInsightTickets } from '../hooks/use-tickets';
import type { InsightTicket } from '../types/actions.types';

const TONE: Record<InsightTicket['stage'], 'neutral' | 'accent' | 'success'> = {
  todo: 'neutral',
  doing: 'accent',
  done: 'success',
  cancelled: 'neutral',
};

/** The tickets made from an insight, each with its status in the tracker. */
export function InsightTickets({ projectId, insightId }: { projectId: string; insightId: string }) {
  const tickets = useInsightTickets(projectId, insightId);
  const list = tickets.data ?? [];
  if (list.length === 0) return null;
  return (
    <ul aria-label="Tickets" className="flex flex-wrap gap-2">
      {list.map((t) => (
        <li key={t.id}>
          <a
            href={t.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-control border border-border bg-surface px-2.5 py-1 text-xs text-fg focus-ring hover:bg-layer-hover"
          >
            <Ticket size={13} aria-hidden="true" className="text-fg-secondary" />
            <span className="font-mono">{t.identifier ?? 'Ticket'}</span>
            <Badge tone={TONE[t.stage]}>{t.stateName ?? STAGE_LABEL[t.stage]}</Badge>
            <ExternalLink size={12} aria-hidden="true" className="text-fg-secondary" />
          </a>
        </li>
      ))}
    </ul>
  );
}
