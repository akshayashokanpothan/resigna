import type { InviteRole, WorkspaceRole } from '../types/workspace.types';

/** Names and one-line explanations shown in Settings → Team. */
export const ROLE_INFO: Record<WorkspaceRole, { label: string; description: string }> = {
  owner: {
    label: 'Owner',
    description: 'Everything, plus billing and handing over the workspace.',
  },
  admin: { label: 'Admin', description: 'Invites people, changes roles and settings.' },
  member: {
    label: 'Member',
    description: 'Does the research: projects, evidence, themes, insights.',
  },
  viewer: { label: 'Viewer', description: 'Reads everything and cannot change anything.' },
};

export const INVITE_ROLES: readonly InviteRole[] = ['member', 'viewer', 'admin'];

/** Owners, admins and members can change research; viewers only read. */
export function canEditResearch(role: WorkspaceRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin' || role === 'member';
}

export function canManageTeam(role: WorkspaceRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

/**
 * What the signed-in person may do to another member. Mirrors the database rules
 * in migration 0029 (the database enforces them; this only decides which buttons show).
 */
export function memberActions(
  me: { userId: string; role: WorkspaceRole },
  target: { userId: string; role: WorkspaceRole },
): { changeRole: InviteRole[]; remove: boolean; leave: boolean; transfer: boolean } {
  const none = { changeRole: [], remove: false, leave: false, transfer: false };
  const isMe = me.userId === target.userId;
  if (target.role === 'owner') return none;
  if (isMe)
    return { ...none, leave: true, changeRole: me.role === 'admin' ? ['member', 'viewer'] : [] };
  if (me.role === 'owner') {
    return {
      changeRole: ['admin', 'member', 'viewer'],
      remove: true,
      leave: false,
      transfer: target.role === 'admin' || target.role === 'member',
    };
  }
  if (me.role === 'admin' && target.role !== 'admin') {
    return { ...none, changeRole: ['member', 'viewer'], remove: true };
  }
  return none;
}

/** The sentence under the invite box when a free workspace is full. */
export function peopleLimitText(limit: number | null, count: number): string | null {
  if (limit === null) return null;
  return `${count} of ${limit} places used on the free plan (open invitations count).`;
}
