import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { sendInviteEmail } from '@/modules/workspace/server/invite-email.server';
import { inviteFailure, inviteLink, signedInUser } from '@/modules/workspace/server/invites.server';

const body = z.object({
  email: z.string().trim().min(3).max(254),
  role: z.enum(['admin', 'member', 'viewer']),
});

/**
 * POST /api/workspaces/:id/invites { email, role }
 * Owners and admins invite someone. The database checks the role, the plan's people limit
 * and duplicates (migration 0029); this route then emails the link. Returns the link too,
 * so it can be copied when email is not set up. The link is shown once and never stored.
 */
export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { supabase, userId, name } = await signedInUser();
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid email' }, { status: 422 });
  }
  const { email, role } = parsed.data;

  const { data, error } = await supabase.rpc('create_workspace_invite', {
    p_workspace_id: id,
    p_email: email,
    p_role: role,
  });
  if (error) return inviteFailure(error.message);
  const row = (data as { invite_id: string; token: string }[])[0]!;

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('name')
    .eq('id', id)
    .single();
  const link = inviteLink(row.token);
  const emailed = await sendInviteEmail({
    to: email.trim().toLowerCase(),
    workspaceName: (workspace?.name as string) ?? 'a workspace',
    inviterName: name,
    role,
    link,
  });
  return NextResponse.json({ inviteId: row.invite_id, link, emailed }, { status: 201 });
}
