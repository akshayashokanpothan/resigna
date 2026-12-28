'use client';

import { useState } from 'react';
import { UserPlus } from '@/shared/icons';
import { Avatar } from '@/shared/components/Avatar';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Menu } from '@/shared/components/Menu';
import { Select } from '@/shared/components/Input';
import { Skeleton } from '@/shared/components/Skeleton';
import { accessLabel } from '../domain/people';
import { useGuestActions, useProjectAccess, useProjectPeople } from '../hooks/use-collaboration';
import type { GuestInvite, GuestRole, ProjectGuest } from '../types/collaboration.types';
import { ShareProjectDialog } from './ShareProjectDialog';

const TONE = { ok: 'success', soon: 'warning', ended: 'danger', none: 'neutral' } as const;
const ROLE_LABEL: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
  viewer: 'Viewer',
  editor: 'Editor',
};

interface ProjectAccessDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
  /** Owners and admins manage guests; everyone else only sees who is here. */
  canManage: boolean;
}

/** Who can open this project: the workspace team (all projects) and guests (this one only). */
export function ProjectAccessDialog({
  open,
  onClose,
  projectId,
  projectName,
  canManage,
}: ProjectAccessDialogProps) {
  const { people } = useProjectPeople(open ? projectId : undefined);
  const access = useProjectAccess(open ? projectId : undefined, canManage);
  const actions = useGuestActions(projectId);
  const [sharing, setSharing] = useState(false);
  const members = people.filter((p) => p.kind === 'member');
  const guestPeople = people.filter((p) => p.kind === 'guest');

  return (
    <>
      <Dialog
        open={open && !sharing}
        onClose={onClose}
        title="People with access"
        description={projectName}
        size="lg"
      >
        <div className="flex flex-col gap-5">
          {canManage && (
            <div className="flex justify-end">
              <Button leadingIcon={UserPlus} onClick={() => setSharing(true)}>
                Share
              </Button>
            </div>
          )}
          <section aria-labelledby="ws-team" className="flex flex-col gap-2">
            <h3 id="ws-team" className="type-label uppercase text-fg-secondary">
              Workspace team · access to all projects
            </h3>
            <ul
              role="list"
              className="flex flex-col divide-y divide-border rounded-card border border-border"
            >
              {members.map((p) => (
                <li key={p.userId} className="flex items-center gap-3 px-3 py-2">
                  <Avatar name={p.name} />
                  <span className="min-w-0 flex-1 truncate text-[13px] text-fg">{p.name}</span>
                  <Badge>{ROLE_LABEL[p.role] ?? p.role}</Badge>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="guests" className="flex flex-col gap-2">
            <h3 id="guests" className="type-label uppercase text-fg-secondary">
              Project guests · this project only
            </h3>
            {canManage && access.isLoading ? (
              <Skeleton className="h-16 w-full rounded-card" />
            ) : canManage ? (
              <GuestRows
                guests={access.data?.guests ?? []}
                invites={access.data?.invites ?? []}
                actions={actions}
              />
            ) : guestPeople.length === 0 ? (
              <p className="text-[13px] text-fg-secondary">No guests.</p>
            ) : (
              <ul
                role="list"
                className="flex flex-col divide-y divide-border rounded-card border border-border"
              >
                {guestPeople.map((p) => (
                  <li key={p.userId} className="flex items-center gap-3 px-3 py-2">
                    <Avatar name={p.name} />
                    <span className="flex-1 text-[13px] text-fg">{p.name}</span>
                    <Badge>{ROLE_LABEL[p.role] ?? p.role}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </Dialog>
      <ShareProjectDialog
        open={open && sharing}
        onClose={() => setSharing(false)}
        projectId={projectId}
        projectName={projectName}
      />
    </>
  );
}

function GuestRows({
  guests,
  invites,
  actions,
}: {
  guests: ProjectGuest[];
  invites: GuestInvite[];
  actions: ReturnType<typeof useGuestActions>;
}) {
  if (guests.length === 0 && invites.length === 0) {
    return (
      <p className="rounded-card border border-dashed border-border px-3 py-4 text-[13px] text-fg-secondary">
        No guests yet. Share this project with a client or a teammate who is not in the workspace.
      </p>
    );
  }
  return (
    <ul
      role="list"
      className="flex flex-col divide-y divide-border rounded-card border border-border"
    >
      {guests.map((g) => {
        const label = accessLabel(g.expiresAt);
        return (
          <li key={g.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <Avatar name={g.name || g.email} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-fg">{g.name || g.email}</p>
              {g.name && <p className="truncate text-xs text-fg-secondary">{g.email}</p>}
            </div>
            <Select
              size="sm"
              aria-label={`Role of ${g.name || g.email}`}
              value={g.role}
              onChange={(e) =>
                actions.setRole.mutate({ userId: g.userId, role: e.target.value as GuestRole })
              }
            >
              <option value="editor">Editor</option>
              <option value="viewer">Viewer</option>
            </Select>
            <Badge tone={TONE[label.tone]}>{label.text}</Badge>
            <Menu
              label={`Access for ${g.name || g.email}`}
              align="end"
              trigger={(props) => (
                <Button size="sm" variant="secondary" {...props}>
                  Extend ▾
                </Button>
              )}
              items={[
                {
                  id: '7',
                  label: 'Add 7 days',
                  onSelect: () =>
                    actions.extend.mutate({ userId: g.userId, change: { addDays: 7 } }),
                },
                {
                  id: '30',
                  label: 'Add 30 days',
                  onSelect: () =>
                    actions.extend.mutate({ userId: g.userId, change: { addDays: 30 } }),
                },
                {
                  id: 'none',
                  label: 'No end date',
                  onSelect: () =>
                    actions.extend.mutate({ userId: g.userId, change: { clear: true } }),
                },
              ]}
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => actions.remove.mutate(g.userId)}
              disabled={actions.remove.isPending}
            >
              Remove
            </Button>
          </li>
        );
      })}
      {invites.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
          <Avatar name={i.email} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] text-fg">{i.email}</p>
            <p className="text-xs text-fg-secondary">
              Invitation {i.status === 'expired' ? 'expired' : 'sent'} · not accepted yet
              {i.accessDays ? ` · ${i.accessDays} days once accepted` : ''}
            </p>
          </div>
          <Badge>{ROLE_LABEL[i.role]}</Badge>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => actions.revokeInvite.mutate(i.id)}
            disabled={actions.revokeInvite.isPending}
          >
            Cancel invite
          </Button>
        </li>
      ))}
    </ul>
  );
}
