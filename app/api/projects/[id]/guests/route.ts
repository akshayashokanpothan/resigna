import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { env } from '@/config/env';
import { periodArgs, periodSummary } from '@/modules/collaboration/domain/people';
import { sendGuestInviteEmail } from '@/modules/collaboration/server/guest-invite-email.server';
import { inviteFailure, signedInUser } from '@/modules/workspace/server/invites.server';

const body = z.object({
  email: z.string().trim().min(3).max(254),
  role: z.enum(['editor', 'viewer']),
  period: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('days'), days: z.number().int().min(1).max(3650) }),
    z.object({ kind: z.literal('until'), until: z.string().datetime() }),
    z.object({ kind: z.literal('none') }),
  ]),
});

/**
 * POST /api/projects/:id/guests { email, role, period }
 * Owners and admins share one project with someone outside the workspace. The database checks
 * the role, the plan's people limit and duplicates (migration 0046); this route then emails the
 * link. The link is shown once and never stored.
 */
export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { supabase, userId, name } = await signedInUser();
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'invalid email' }, { status: 422 });
  const { email, role, period } = parsed.data;
  const args = periodArgs(period);

  const { data, error } = await supabase.rpc('create_project_guest_invite', {
    p_project_id: id,
    p_email: email,
    p_role: role,
    p_access_days: args.days,
    p_access_until: args.until,
  });
  if (error) return inviteFailure(error.message);
  const row = (data as { invite_id: string; token: string }[])[0]!;

  const { data: project } = await supabase
    .from('projects')
    .select('name, workspaces(name)')
    .eq('id', id)
    .single();
  const workspace = (project as { workspaces?: { name?: string } | null } | null)?.workspaces;
  const link = `${env.NEXT_PUBLIC_APP_URL}/guest-invite/${row.token}`;
  const emailed = await sendGuestInviteEmail({
    to: email.trim().toLowerCase(),
    projectName: (project?.name as string) ?? 'a project',
    workspaceName: workspace?.name ?? 'a workspace',
    inviterName: name,
    role,
    periodText:
      period.kind === 'none'
        ? 'Your access has no end date.'
        : period.kind === 'days'
          ? `Your access lasts ${period.days} days from the day you accept.`
          : `Your access ends on ${periodSummary(period)
              .replace(/^Ends /, '')
              .replace(/\..*$/, '')}.`,
    link,
  });
  return NextResponse.json({ inviteId: row.invite_id, link, emailed }, { status: 201 });
}
