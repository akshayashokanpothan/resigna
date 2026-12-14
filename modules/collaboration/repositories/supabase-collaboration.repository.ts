import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import type {
  GuestInvite,
  GuestInvitePreview,
  GuestRole,
  MyGuestProject,
  ProjectAccess,
  ProjectGuest,
  ProjectPerson,
} from '../types/collaboration.types';

type Row = Record<string, unknown>;

function fail(error: PostgrestError): never {
  throw new AppError({ code: ErrorCode.WORKSPACE_NOT_FOUND, message: error.message, cause: error });
}

/** Guest access and "who is in this project" (migration 0046). Every call is a database function. */
export class SupabaseCollaborationRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async people(projectId: string): Promise<ProjectPerson[]> {
    const { data, error } = await this.supabase.rpc('project_people', { p_project_id: projectId });
    if (error) fail(error);
    return ((data ?? []) as Row[]).map((r) => ({
      userId: r.user_id as string,
      name: (r.name as string) || 'Someone',
      email: (r.email as string | null) ?? null,
      kind: r.kind as ProjectPerson['kind'],
      role: r.role as string,
    }));
  }

  /** Guests and open invitations (owners and admins only). */
  async access(projectId: string): Promise<ProjectAccess> {
    const { data, error } = await this.supabase.rpc('project_guest_list', {
      p_project_id: projectId,
    });
    if (error) fail(error);
    const guests: ProjectGuest[] = [];
    const invites: GuestInvite[] = [];
    for (const r of (data ?? []) as Row[]) {
      if (r.kind === 'guest') {
        guests.push({
          id: r.id as string,
          userId: r.user_id as string,
          email: r.email as string,
          name: (r.name as string) || '',
          role: r.role as GuestRole,
          expiresAt: (r.expires_at as string | null) ?? null,
          status: r.status as ProjectGuest['status'],
        });
      } else {
        invites.push({
          id: r.id as string,
          email: r.email as string,
          role: r.role as GuestRole,
          accessDays: (r.access_days as number | null) ?? null,
          accessUntil: (r.expires_at as string | null) ?? null,
          linkExpiresAt: r.invite_expires_at as string,
          status: r.status as GuestInvite['status'],
        });
      }
    }
    return { guests, invites };
  }

  async extend(
    projectId: string,
    userId: string,
    change: { addDays?: number; until?: string; clear?: boolean },
  ): Promise<void> {
    const { error } = await this.supabase.rpc('extend_project_guest', {
      p_project_id: projectId,
      p_user_id: userId,
      p_add_days: change.addDays ?? null,
      p_until: change.until ?? null,
      p_clear: change.clear ?? false,
    });
    if (error) fail(error);
  }

  async setRole(projectId: string, userId: string, role: GuestRole): Promise<void> {
    const { error } = await this.supabase.rpc('set_project_guest_role', {
      p_project_id: projectId,
      p_user_id: userId,
      p_role: role,
    });
    if (error) fail(error);
  }

  async remove(projectId: string, userId: string): Promise<void> {
    const { error } = await this.supabase.rpc('remove_project_guest', {
      p_project_id: projectId,
      p_user_id: userId,
    });
    if (error) fail(error);
  }

  async revokeInvite(inviteId: string): Promise<void> {
    const { error } = await this.supabase.rpc('revoke_project_guest_invite', {
      p_invite_id: inviteId,
    });
    if (error) fail(error);
  }

  async myGuestProjects(): Promise<MyGuestProject[]> {
    const { data, error } = await this.supabase.rpc('my_guest_projects');
    if (error) fail(error);
    return ((data ?? []) as Row[]).map((r) => ({
      projectId: r.project_id as string,
      projectName: r.project_name as string,
      workspaceId: r.workspace_id as string,
      workspaceName: r.workspace_name as string,
      role: r.role as GuestRole,
      expiresAt: (r.expires_at as string | null) ?? null,
    }));
  }

  async invitePreview(token: string): Promise<GuestInvitePreview | null> {
    const { data, error } = await this.supabase.rpc('project_guest_invite_preview', {
      p_token: token,
    });
    if (error) fail(error);
    const r = ((data ?? []) as Row[])[0];
    if (!r) return null;
    return {
      projectName: r.project_name as string,
      workspaceName: r.workspace_name as string,
      inviterName: (r.inviter_name as string) || 'Someone',
      email: r.email as string,
      role: r.role as GuestRole,
      status: r.status as GuestInvitePreview['status'],
      accessDays: (r.access_days as number | null) ?? null,
      accessUntil: (r.access_until as string | null) ?? null,
      emailMatches: !!r.email_matches,
    };
  }

  /** Joins the project; returns its id. */
  async acceptInvite(token: string): Promise<string> {
    const { data, error } = await this.supabase.rpc('accept_project_guest_invite', {
      p_token: token,
    });
    if (error) fail(error);
    return data as string;
  }
}
