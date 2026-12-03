import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import type {
  InvitePreview,
  InviteRole,
  InviteStatus,
  TeamMember,
  WorkspaceInvite,
  WorkspaceRole,
} from '../types/workspace.types';

type Row = Record<string, unknown>;

function fail(error: PostgrestError): never {
  throw new AppError({ code: ErrorCode.WORKSPACE_NOT_FOUND, message: error.message, cause: error });
}

/**
 * The people side of a workspace (migration 0029). Reads go through RLS and
 * database functions; invites are created through the server route (it sends the
 * email), everything else is a function call that checks the caller's role.
 */
export class SupabaseTeamRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async members(workspaceId: string): Promise<TeamMember[]> {
    const { data, error } = await this.supabase.rpc('workspace_member_list', {
      p_workspace_id: workspaceId,
    });
    if (error) fail(error);
    return ((data ?? []) as Row[]).map((r) => ({
      userId: r.user_id as string,
      email: r.email as string,
      name: (r.name as string) || '',
      avatarUrl: (r.avatar_url as string | null) ?? null,
      role: r.role as WorkspaceRole,
      joinedAt: r.joined_at as string,
      lastSignInAt: (r.last_sign_in_at as string | null) ?? null,
    }));
  }

  /** Open invitations (admins only: RLS returns nothing to others). */
  async invites(workspaceId: string): Promise<WorkspaceInvite[]> {
    const { data, error } = await this.supabase
      .from('workspace_invites')
      .select('id, email, role, created_at, expires_at, sent_count')
      .eq('workspace_id', workspaceId)
      .is('accepted_at', null)
      .is('revoked_at', null)
      .order('created_at', { ascending: false });
    if (error) fail(error);
    const now = Date.now();
    return ((data ?? []) as Row[]).map((r) => ({
      id: r.id as string,
      email: r.email as string,
      role: r.role as InviteRole,
      createdAt: r.created_at as string,
      expiresAt: r.expires_at as string,
      sentCount: r.sent_count as number,
      status: new Date(r.expires_at as string).getTime() <= now ? 'expired' : 'open',
    }));
  }

  /** How many places the plan allows (null = no limit) and how many are used. */
  async people(workspaceId: string): Promise<{ limit: number | null; count: number }> {
    const [limit, count] = await Promise.all([
      this.supabase.rpc('workspace_people_limit', { p_workspace_id: workspaceId }),
      this.supabase.rpc('workspace_people_count', { p_workspace_id: workspaceId }),
    ]);
    if (limit.error) fail(limit.error);
    if (count.error) fail(count.error);
    return { limit: (limit.data as number | null) ?? null, count: (count.data as number) ?? 0 };
  }

  async setRole(workspaceId: string, userId: string, role: InviteRole): Promise<void> {
    const { error } = await this.supabase.rpc('set_workspace_member_role', {
      p_workspace_id: workspaceId,
      p_user_id: userId,
      p_role: role,
    });
    if (error) fail(error);
  }

  /** Removes someone, or leaves when userId is the caller. */
  async remove(workspaceId: string, userId: string): Promise<void> {
    const { error } = await this.supabase.rpc('remove_workspace_member', {
      p_workspace_id: workspaceId,
      p_user_id: userId,
    });
    if (error) fail(error);
  }

  async transferOwnership(workspaceId: string, userId: string): Promise<void> {
    const { error } = await this.supabase.rpc('transfer_workspace_ownership', {
      p_workspace_id: workspaceId,
      p_user_id: userId,
    });
    if (error) fail(error);
  }

  async revokeInvite(inviteId: string): Promise<void> {
    const { error } = await this.supabase.rpc('revoke_workspace_invite', { p_invite_id: inviteId });
    if (error) fail(error);
  }

  async preview(token: string): Promise<InvitePreview | null> {
    const { data, error } = await this.supabase.rpc('workspace_invite_preview', { p_token: token });
    if (error) fail(error);
    const r = ((data ?? []) as Row[])[0];
    if (!r) return null;
    return {
      workspaceId: r.workspace_id as string,
      workspaceName: r.workspace_name as string,
      inviterName: r.inviter_name as string,
      email: r.email as string,
      role: r.role as InviteRole,
      status: r.status as InviteStatus,
      expiresAt: r.expires_at as string,
      emailMatches: Boolean(r.email_matches),
      alreadyMember: Boolean(r.already_member),
    };
  }

  /** Joins the workspace and returns its id. */
  async accept(token: string): Promise<string> {
    const { data, error } = await this.supabase.rpc('accept_workspace_invite', { p_token: token });
    if (error) fail(error);
    return data as string;
  }
}
