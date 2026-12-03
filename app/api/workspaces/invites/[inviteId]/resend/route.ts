import { NextResponse, type NextRequest } from 'next/server';
import { sendInviteEmail } from '@/modules/workspace/server/invite-email.server';
import { inviteFailure, inviteLink, signedInUser } from '@/modules/workspace/server/invites.server';

/**
 * POST /api/workspaces/invites/:inviteId/resend
 * Makes a fresh link (the old one stops working) with a new 7-day expiry, and emails it.
 */
export async function POST(_request: NextRequest, ctx: { params: Promise<{ inviteId: string }> }) {
  const { inviteId } = await ctx.params;
  const { supabase, userId, name } = await signedInUser();
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  const { data: invite } = await supabase
    .from('workspace_invites')
    .select('email, role, workspace_id')
    .eq('id', inviteId)
    .maybeSingle();
  if (!invite) return NextResponse.json({ error: 'invite not found' }, { status: 404 });

  const { data: token, error } = await supabase.rpc('renew_workspace_invite', {
    p_invite_id: inviteId,
  });
  if (error) return inviteFailure(error.message);

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('name')
    .eq('id', invite.workspace_id as string)
    .single();
  const link = inviteLink(token as string);
  const emailed = await sendInviteEmail({
    to: invite.email as string,
    workspaceName: (workspace?.name as string) ?? 'a workspace',
    inviterName: name,
    role: invite.role as 'admin' | 'member' | 'viewer',
    link,
  });
  return NextResponse.json({ link, emailed });
}
