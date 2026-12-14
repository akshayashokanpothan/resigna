export type GuestRole = 'editor' | 'viewer';

/** How long a guest keeps access once they accept. */
export type AccessPeriod =
  { kind: 'days'; days: number } | { kind: 'until'; until: string } | { kind: 'none' };

/** Someone who works in a project: a workspace member or a guest. */
export interface ProjectPerson {
  userId: string;
  name: string;
  /** Only workspace owners and admins see emails. */
  email: string | null;
  kind: 'member' | 'guest';
  role: string;
}

export interface ProjectGuest {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: GuestRole;
  /** null = no end date. */
  expiresAt: string | null;
  status: 'active' | 'ended';
}

export interface GuestInvite {
  id: string;
  email: string;
  role: GuestRole;
  accessDays: number | null;
  accessUntil: string | null;
  /** When the 7-day invitation link stops working. */
  linkExpiresAt: string;
  status: 'open' | 'expired';
}

export interface ProjectAccess {
  guests: ProjectGuest[];
  invites: GuestInvite[];
}

export interface MyGuestProject {
  projectId: string;
  projectName: string;
  workspaceId: string;
  workspaceName: string;
  role: GuestRole;
  expiresAt: string | null;
}

export type GuestInviteStatus = 'open' | 'accepted' | 'revoked' | 'expired';

export interface GuestInvitePreview {
  projectName: string;
  workspaceName: string;
  inviterName: string;
  email: string;
  role: GuestRole;
  status: GuestInviteStatus;
  accessDays: number | null;
  accessUntil: string | null;
  emailMatches: boolean;
}

/** Who made a thing: a person, or the AI (accepted by a person). */
export type AuthorFilter = 'everyone' | 'me' | 'ai' | (string & {});
