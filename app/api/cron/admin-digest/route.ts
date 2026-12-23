import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { emailConfigured, sendEmail } from '@/modules/email/server/send.server';
import { APP_URL } from '@/shared/constants/app.constants';
import { IS_BETA } from '@/shared/constants/release';

export const maxDuration = 60;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * GET /api/cron/admin-digest (Vercel Cron, daily; vercel.json).
 * Emails owners and support admins the list of things that need attention (the Alerts page).
 * Sends nothing when all is clear. Only GA sends: BA shares the database and would send a
 * second copy. Needs CRON_SECRET, SUPABASE_SECRET_KEY and RESEND_API_KEY.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
  }
  if (IS_BETA) return NextResponse.json({ skipped: 'only GA sends the digest' });
  if (!hasAdminSupabase() || !emailConfigured()) {
    return NextResponse.json({ skipped: 'email is not configured' }, { status: 503 });
  }
  try {
    const admin = createAdminSupabaseClient();
    const { data: alerts, error } = await admin.rpc('admin_alerts_for_digest');
    if (error) throw new Error(error.message);
    const rows = (alerts ?? []) as {
      severity: string;
      title: string;
      detail: string;
      workspace_name: string | null;
    }[];
    if (rows.length === 0) return NextResponse.json({ sent: 0, alerts: 0 });
    const { data: people, error: peopleError } = await admin.rpc('admin_digest_recipients');
    if (peopleError) throw new Error(peopleError.message);
    const urgent = rows.filter((r) => r.severity === 'high').length;
    const html =
      `<p>${rows.length} thing${rows.length === 1 ? '' : 's'} need attention${urgent ? `, ${urgent} urgent` : ''}.</p><ul>` +
      rows
        .map(
          (r) =>
            `<li><strong>${esc(r.title)}</strong>${r.workspace_name ? ` · ${esc(r.workspace_name)}` : ''}<br>${esc(r.detail)}</li>`,
        )
        .join('') +
      `</ul><p><a href="${esc(process.env.NEXT_PUBLIC_ADMIN_URL || APP_URL)}/admin/alerts">Open the alerts</a></p>`;
    let sent = 0;
    for (const p of (people ?? []) as { email: string }[]) {
      if (
        await sendEmail({
          to: p.email,
          subject: `Resigna admin: ${rows.length} need attention${urgent ? ` (${urgent} urgent)` : ''}`,
          html,
        })
      ) {
        sent += 1;
      }
    }
    return NextResponse.json({ sent, alerts: rows.length });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
