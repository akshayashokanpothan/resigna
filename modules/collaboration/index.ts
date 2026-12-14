// modules/collaboration/index.ts — Public API
export type {
  AccessPeriod,
  AuthorFilter,
  GuestRole,
  MyGuestProject,
  ProjectPerson,
} from './types/collaboration.types';
export { accessLabel, colorForUser, filterByAuthor, personName } from './domain/people';
export {
  useProjectPeople,
  useProjectAccess,
  useGuestActions,
  useMyGuestProjects,
} from './hooks/use-collaboration';
export { AuthorChip, authorEdge } from './components/AuthorChip';
export { AuthorFilterBar, useAuthorFilter } from './components/AuthorFilterBar';
export { EvidenceMixBar } from './components/EvidenceMixBar';
export { ProjectAccessDialog } from './components/ProjectAccessDialog';
export { ShareProjectDialog } from './components/ShareProjectDialog';
export { GuestInviteAccept } from './components/GuestInviteAccept';
export { SharedWithYou } from './components/SharedWithYou';
export { GuestBanner, useGuestAccess } from './components/GuestBanner';
