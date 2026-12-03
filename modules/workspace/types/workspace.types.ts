export interface Workspace {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

/** owner > admin > member > viewer (migration 0029). */
export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'viewer';

/** Roles an invite can give (the owner is the one who made the workspace). */
export type InviteRole = Exclude<WorkspaceRole, 'owner'>;

export interface WorkspaceMember {
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  joinedAt: string;
}

/** A workspace together with the signed-in person's role in it. */
export interface MyWorkspace extends Workspace {
  role: WorkspaceRole;
}

/** One row of Settings → Team → People. */
export interface TeamMember {
  userId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: WorkspaceRole;
  joinedAt: string;
  /** Only admins see this. */
  lastSignInAt: string | null;
}

export type InviteStatus = 'open' | 'expired' | 'accepted' | 'revoked';

/** An invite as admins see it in Settings → Team → Invitations. */
export interface WorkspaceInvite {
  id: string;
  email: string;
  role: InviteRole;
  createdAt: string;
  expiresAt: string;
  sentCount: number;
  status: Exclude<InviteStatus, 'accepted' | 'revoked'>;
}

/** What the invite page shows before someone joins. */
export interface InvitePreview {
  workspaceId: string;
  workspaceName: string;
  inviterName: string;
  email: string;
  role: InviteRole;
  status: InviteStatus;
  expiresAt: string;
  /** The signed-in email is the invited one. */
  emailMatches: boolean;
  alreadyMember: boolean;
}
