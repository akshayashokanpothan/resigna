'use client';

import { useState } from 'react';
import { LogOut, MailPlus, RefreshCw, UserMinus, X } from '@/shared/icons';
import { useCurrentUser } from '@/modules/auth';
import { Avatar } from '@/shared/components/Avatar';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { Select } from '@/shared/components/Input';
import { Skeleton } from '@/shared/components/Skeleton';
import { formatRelativeDate } from '@/shared/utils/format';
import { ROLE_INFO, memberActions, peopleLimitText } from '../domain/roles';
import { useFirstWorkspace } from '../hooks/use-workspace';
import { useTeam, useTeamActions } from '../hooks/use-team';
import type { InviteRole, TeamMember, WorkspaceInvite } from '../types/workspace.types';
import { InviteDialog } from './InviteDialog';

type Confirm =
  | { kind: 'remove'; member: TeamMember }
  | { kind: 'leave' }
  | { kind: 'transfer'; member: TeamMember };

/** Settings → Team: the people in the workspace, their roles, and open invitations. */
export function TeamSettings() {
  const { user } = useCurrentUser();
  const { workspace } = useFirstWorkspace();
  const canManage = workspace?.role === 'owner' || workspace?.role === 'admin';
  const team = useTeam(workspace?.id, canManage);
  const actions = useTeamActions(workspace?.id);
  const [inviting, setInviting] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  if (!workspace || !user || team.isLoading) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <span className="sr-only">Loading your team</span>
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }
  if (team.isError || !team.data) {
    return (
      <EmptyState
        size="compact"
        title="Could not load your team"
        description="Check your connection and try again."
        action={
          <Button variant="secondary" onClick={() => void team.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  const { members, invites, people } = team.data;
  const me = { userId: user.id, role: workspace.role };
  const limitText = peopleLimitText(people.limit, people.count);
  const full = people.limit !== null && people.count >= people.limit;

  return (
    <div className="flex flex-col gap-8">
      {canManage ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-fg-secondary">
            {limitText ?? `${members.length} people in ${workspace.name}.`}
            {full && ' Upgrade to add more people.'}
          </p>
          <Button leadingIcon={MailPlus} onClick={() => setInviting(true)} disabled={full}>
            Invite people
          </Button>
        </div>
      ) : (
        <p className="text-[13px] text-fg-secondary">
          You are {ROLE_INFO[workspace.role].label === 'Admin' ? 'an' : 'a'}{' '}
          {ROLE_INFO[workspace.role].label.toLowerCase()} in {workspace.name}.{' '}
          {ROLE_INFO[workspace.role].description} Ask an owner or admin to invite people.
        </p>
      )}

      <section aria-labelledby="people-heading" className="flex flex-col gap-3">
        <h2 id="people-heading" className="text-[15px] font-semibold text-fg">
          People
        </h2>
        <ul
          role="list"
          className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface"
        >
          {members.map((member) => {
            const can = memberActions(me, member);
            const isMe = member.userId === user.id;
            const label = member.name || member.email;
            return (
              <li
                key={member.userId}
                className="flex min-h-14 items-center justify-between gap-4 px-4 py-3 max-sm:flex-col max-sm:items-start"
              >
                <div className="flex min-w-0 items-center gap-3 max-sm:max-w-full">
                  <Avatar name={label} size="lg" />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-fg">
                      {label}
                      {isMe && <span className="font-normal text-fg-secondary"> (you)</span>}
                    </p>
                    <p className="truncate text-xs text-fg-secondary">
                      {member.name ? `${member.email} · ` : ''}
                      {member.lastSignInAt
                        ? `Active ${formatRelativeDate(member.lastSignInAt)}`
                        : `Joined ${formatRelativeDate(member.joinedAt)}`}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2 max-sm:max-w-full max-sm:flex-wrap">
                  {can.changeRole.length > 0 && !isMe ? (
                    <Select
                      size="sm"
                      aria-label={`Role of ${label}`}
                      value={member.role}
                      disabled={actions.setRole.isPending}
                      onChange={(e) =>
                        actions.setRole.mutate({
                          userId: member.userId,
                          role: e.target.value as InviteRole,
                        })
                      }
                    >
                      {can.changeRole.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_INFO[r].label}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <Badge tone={member.role === 'owner' ? 'accent' : 'neutral'}>
                      {ROLE_INFO[member.role].label}
                    </Badge>
                  )}
                  {can.transfer && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirm({ kind: 'transfer', member })}
                    >
                      Make owner
                    </Button>
                  )}
                  {can.remove && (
                    <Button
                      size="sm"
                      variant="ghost"
                      leadingIcon={UserMinus}
                      aria-label={`Remove ${label}`}
                      onClick={() => setConfirm({ kind: 'remove', member })}
                    >
                      Remove
                    </Button>
                  )}
                  {can.leave && (
                    <Button
                      size="sm"
                      variant="ghost"
                      leadingIcon={LogOut}
                      onClick={() => setConfirm({ kind: 'leave' })}
                    >
                      Leave
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {canManage && (
        <section aria-labelledby="invites-heading" className="flex flex-col gap-3">
          <h2 id="invites-heading" className="text-[15px] font-semibold text-fg">
            Invitations
          </h2>
          {invites.length === 0 ? (
            <p className="rounded-card border border-border bg-surface px-4 py-6 text-center text-[13px] text-fg-secondary">
              No open invitations. Invite people to work on research together.
            </p>
          ) : (
            <ul
              role="list"
              className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface"
            >
              {invites.map((invite) => (
                <InviteRow
                  key={invite.id}
                  invite={invite}
                  busy={actions.resend.isPending || actions.revoke.isPending}
                  onResend={() => actions.resend.mutate(invite.id)}
                  onRevoke={() => actions.revoke.mutate(invite.id)}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="roles-heading" className="flex flex-col gap-3">
        <h2 id="roles-heading" className="text-[15px] font-semibold text-fg">
          What each role can do
        </h2>
        <dl className="grid gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-2">
          {(['owner', 'admin', 'member', 'viewer'] as const).map((role) => (
            <div key={role}>
              <dt className="text-[13px] font-medium text-fg">{ROLE_INFO[role].label}</dt>
              <dd className="text-xs text-fg-secondary">{ROLE_INFO[role].description}</dd>
            </div>
          ))}
        </dl>
      </section>

      <InviteDialog
        open={inviting}
        onClose={() => setInviting(false)}
        workspaceId={workspace.id}
        workspaceName={workspace.name}
        canMakeAdmins={workspace.role === 'owner'}
      />

      {confirm?.kind === 'remove' && (
        <ConfirmDialog
          title={`Remove ${confirm.member.name || confirm.member.email}?`}
          description="They lose access to this workspace at once. Everything they added stays here."
          confirmLabel="Remove"
          pending={actions.remove.isPending}
          onClose={() => setConfirm(null)}
          onConfirm={() =>
            actions.remove.mutate(confirm.member.userId, { onSettled: () => setConfirm(null) })
          }
        />
      )}
      {confirm?.kind === 'leave' && (
        <ConfirmDialog
          title={`Leave ${workspace.name}?`}
          description="You lose access to its research. Someone has to invite you again to come back. Everything you added stays."
          confirmLabel="Leave workspace"
          pending={actions.leave.isPending}
          onClose={() => setConfirm(null)}
          onConfirm={() => actions.leave.mutate(user.id, { onSettled: () => setConfirm(null) })}
        />
      )}
      {confirm?.kind === 'transfer' && (
        <ConfirmDialog
          title={`Make ${confirm.member.name || confirm.member.email} the owner?`}
          description="They get billing and control of the workspace. You become an admin. Only they can hand it back."
          confirmLabel="Make owner"
          pending={actions.transfer.isPending}
          onClose={() => setConfirm(null)}
          onConfirm={() =>
            actions.transfer.mutate(confirm.member.userId, { onSettled: () => setConfirm(null) })
          }
        />
      )}
    </div>
  );
}

function InviteRow({
  invite,
  busy,
  onResend,
  onRevoke,
}: {
  invite: WorkspaceInvite;
  busy: boolean;
  onResend: () => void;
  onRevoke: () => void;
}) {
  return (
    <li className="flex min-h-14 items-center justify-between gap-4 px-4 py-3 max-sm:flex-col max-sm:items-start">
      <div className="min-w-0 max-sm:max-w-full">
        <p className="truncate text-[13px] font-medium text-fg">{invite.email}</p>
        <p className="text-xs text-fg-secondary">
          {ROLE_INFO[invite.role].label} · Sent {formatRelativeDate(invite.createdAt)}
          {invite.sentCount > 1 ? ` (${invite.sentCount} times)` : ''}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2 max-sm:max-w-full max-sm:flex-wrap">
        <Badge tone={invite.status === 'expired' ? 'warning' : 'info'}>
          {invite.status === 'expired' ? 'Expired' : 'Pending'}
        </Badge>
        <Button
          size="sm"
          variant="ghost"
          leadingIcon={RefreshCw}
          disabled={busy}
          onClick={onResend}
        >
          Resend
        </Button>
        <Button
          size="sm"
          variant="ghost"
          leadingIcon={X}
          aria-label={`Cancel the invitation for ${invite.email}`}
          disabled={busy}
          onClick={onRevoke}
        >
          Cancel
        </Button>
      </div>
    </li>
  );
}

function ConfirmDialog({
  title,
  description,
  confirmLabel,
  pending,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onClose={onClose} size="sm" title={title} description={description}>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm} isLoading={pending} loadingText="Working…">
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
