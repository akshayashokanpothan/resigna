// modules/workspace/index.ts — Public API
export type {
  InvitePreview,
  InviteRole,
  InviteStatus,
  MyWorkspace,
  TeamMember,
  Workspace,
  WorkspaceInvite,
  WorkspaceMember,
  WorkspaceRole,
} from './types/workspace.types';
export type { WorkspaceRepository } from './repositories/workspace.repository';
export { workspaceService } from './services/workspace.service';
export { useTeam, useTeamActions } from './hooks/use-team';
export { AnnouncementBanner } from './components/AnnouncementBanner';
export { useWorkspaces, useFirstWorkspace, useWorkspaceAccess } from './hooks/use-workspace';
export { deriveWorkspaceName, generateWorkspaceSlug } from './domain/workspace.domain';
export {
  INVITE_ROLES,
  ROLE_INFO,
  canEditResearch,
  canManageTeam,
  memberActions,
  peopleLimitText,
} from './domain/roles';
export { TeamSettings } from './components/TeamSettings';
export { InviteAccept } from './components/InviteAccept';
export { WorkspaceLockGate } from './components/WorkspaceLockGate';
