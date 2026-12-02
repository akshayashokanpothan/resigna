export interface Project {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  status: 'active' | 'archived';
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectInput {
  workspaceId: string;
  name: string;
  description?: string | null;
  createdBy: string;
}

export type UpdateProjectInput = Partial<Pick<Project, 'name' | 'description' | 'status'>>;

/** A project in the trash (migration 0028). */
export interface TrashedProject {
  id: string;
  name: string;
  description: string | null;
  deletedAt: string;
  deletedByEmail: string | null;
  /** When the daily job removes it for good. */
  purgeAfter: string;
  /** Workspace owners and admins can restore. */
  canRestore: boolean;
}
