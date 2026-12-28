'use client';

import { useMemo, useState } from 'react';
import { MoreHorizontal, Pencil, Trash2, Upload, UserPlus } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { ConfirmDeleteDialog } from '@/shared/components/ConfirmDeleteDialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { IconButton } from '@/shared/components/IconButton';
import { Menu } from '@/shared/components/Menu';
import { CONTACT_META, FREE_PANEL_LIMIT, maskEmail } from '../domain/panel';
import { usePanel, useRemovePerson } from '../hooks/use-panel';
import type { ContactStatus, PanelPerson } from '../types/panel.types';
import { ImportDialog } from './ImportDialog';
import { PersonDialog } from './PersonDialog';

type Filter = 'all' | ContactStatus;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'available', label: 'Available' },
  { id: 'invited', label: 'Invited' },
  { id: 'do_not_contact', label: 'Do not contact' },
];

interface PanelTabProps {
  projectId: string;
}

/** The project's participant panel: people who can be invited, with contact details. */
export function PanelTab({ projectId }: PanelTabProps) {
  const panel = usePanel(projectId);
  const remove = useRemovePerson(projectId);
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<PanelPerson | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState<PanelPerson | null>(null);

  const people = useMemo(() => panel.data ?? [], [panel.data]);
  const shown = filter === 'all' ? people : people.filter((p) => p.contactStatus === filter);
  const emails = useMemo(() => people.map((p) => p.email), [people]);

  const actions = (
    <div className="flex gap-2">
      <Button size="sm" variant="ghost" leadingIcon={Upload} onClick={() => setImporting(true)}>
        Import CSV
      </Button>
      <Button size="sm" variant="ghost" leadingIcon={UserPlus} onClick={() => setEditing('new')}>
        Add person
      </Button>
    </div>
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="type-heading-sm">Participant panel</h2>
          <p className="type-caption text-fg-secondary">
            People you can invite to studies. Contact details stay here, never in findings.
          </p>
        </div>
        {actions}
      </div>

      {panel.isError ? (
        <EmptyState
          icon={UserPlus}
          title="Could not load the panel"
          description="Check your connection and try again. Only people who can edit this project see the panel."
          action={
            <Button size="sm" variant="ghost" onClick={() => void panel.refetch()}>
              Try again
            </Button>
          }
        />
      ) : panel.isLoading ? null : people.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title="No one on the panel yet"
          description={`Add people you may invite, or import a CSV. The Free plan keeps up to ${FREE_PANEL_LIMIT} people per project.`}
          action={actions}
        />
      ) : (
        <>
          <div className="flex gap-1.5 px-4 py-2" role="group" aria-label="Filter the panel">
            {FILTERS.map((f) => {
              const count =
                f.id === 'all'
                  ? people.length
                  : people.filter((p) => p.contactStatus === f.id).length;
              return (
                <Button
                  key={f.id}
                  size="sm"
                  variant={filter === f.id ? 'secondary' : 'ghost'}
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label} {count}
                </Button>
              );
            })}
          </div>
          <ul role="list" aria-label="Panel" className="flex flex-col">
            {shown.map((person) => {
              const meta = CONTACT_META[person.contactStatus];
              return (
                <li
                  key={person.id}
                  className="flex min-h-11 items-center gap-3 border-b border-border px-4 py-1.5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="text-[13px] font-medium text-fg">{person.name}</span>
                    <span className="ml-2 text-xs text-fg-secondary">
                      {maskEmail(person.email)}
                    </span>
                  </span>
                  <span className="w-44 shrink-0 truncate text-xs text-fg-secondary max-sm:hidden">
                    {person.segment ?? ''}
                  </span>
                  <Badge tone={meta.tone} dot className="shrink-0">
                    {meta.label}
                  </Badge>
                  <Menu
                    label={`Actions for ${person.name}`}
                    align="end"
                    items={[
                      {
                        id: 'edit',
                        label: 'Edit',
                        icon: Pencil,
                        onSelect: () => setEditing(person),
                      },
                      {
                        id: 'remove',
                        label: 'Remove from panel',
                        icon: Trash2,
                        destructive: true,
                        onSelect: () => setRemoving(person),
                      },
                    ]}
                    trigger={(props) => (
                      <IconButton
                        {...props}
                        icon={MoreHorizontal}
                        label={`Actions for ${person.name}`}
                        tooltipSide="left"
                        size="sm"
                      />
                    )}
                  />
                </li>
              );
            })}
          </ul>
        </>
      )}

      <PersonDialog
        projectId={projectId}
        open={editing !== null}
        onClose={() => setEditing(null)}
        person={editing && editing !== 'new' ? editing : undefined}
      />
      <ImportDialog
        projectId={projectId}
        open={importing}
        onClose={() => setImporting(false)}
        existingEmails={emails}
      />
      <ConfirmDeleteDialog
        open={removing !== null}
        title={`Remove ${removing?.name ?? 'this person'}?`}
        description="They are removed from the panel with their contact details. Research already done with them stays."
        confirmLabel="Remove"
        isPending={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) remove.mutate(removing.id, { onSuccess: () => setRemoving(null) });
        }}
      />
    </>
  );
}
