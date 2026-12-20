import 'server-only';
import { after } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { APP_URL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { IS_BETA } from '@/shared/constants/release';
import { claimEmail, releaseEmail } from './log.server';
import { sendEmail, emailConfigured } from './send.server';
import {
  trialEndedEmail,
  trialEndingEmail,
  trialStartedEmail,
  welcomeEmail,
  type RenderedEmail,
} from './templates.server';

const billingUrl = () => `${APP_URL}${ROUTES.settingsSection('billing')}`;

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

/**
 * Sends once per dedupe key; frees the key again if the send fails. Only GA sends these
 * notification emails (Akshay, 20 Dec 2026): BA shares the database, so a BA send would
 * use up the once-only key and GA would never send it.
 */
async function sendOnce(
  admin: SupabaseClient,
  key: string,
  meta: { kind: string; userId?: string; workspaceId?: string },
  to: string,
  mail: RenderedEmail,
): Promise<boolean> {
  if (IS_BETA || !emailConfigured()) return false;
  if (!(await claimEmail(admin, key, meta))) return false;
  const ok = await sendEmail({ to, subject: mail.subject, html: mail.html });
  if (!ok) await releaseEmail(admin, key);
  return ok;
}

const NEW_ACCOUNT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

/** Welcome email for a brand new account, at most once. Older accounts get nothing. */
export async function sendWelcomeOnce(
  admin: SupabaseClient,
  user: {
    id: string;
    email?: string | null;
    created_at?: string;
    user_metadata?: Record<string, unknown>;
  },
): Promise<boolean> {
  if (!user.email || !user.created_at) return false;
  if (Date.now() - new Date(user.created_at).getTime() > NEW_ACCOUNT_WINDOW_MS) return false;
  const meta = user.user_metadata ?? {};
  const name =
    typeof meta.full_name === 'string'
      ? meta.full_name
      : typeof meta.name === 'string'
        ? meta.name
        : null;
  return sendOnce(
    admin,
    `welcome:${user.id}`,
    { kind: 'welcome', userId: user.id },
    user.email,
    welcomeEmail({ name, appUrl: `${APP_URL}${ROUTES.overview}`, trialUrl: billingUrl() }),
  );
}

export async function sendTrialStarted(
  admin: SupabaseClient,
  input: { userId: string; email: string; workspaceId: string; trialEndsAt: string },
): Promise<boolean> {
  return sendOnce(
    admin,
    `trial-started:${input.workspaceId}:${input.trialEndsAt}`,
    { kind: 'trial-started', userId: input.userId, workspaceId: input.workspaceId },
    input.email,
    trialStartedEmail({ endsOn: longDate(input.trialEndsAt), billingUrl: billingUrl() }),
  );
}

interface TrialRow {
  workspace_id: string;
  trial_ends_at: string;
}

/** The owner's email for a workspace, or null. Billing emails go to the owner only. */
async function ownerOf(admin: SupabaseClient, workspaceId: string) {
  const { data } = await admin
    .from('workspace_members')
    .select('user_id')
    .eq('workspace_id', workspaceId)
    .eq('role', 'owner')
    .limit(1)
    .maybeSingle();
  if (!data?.user_id) return null;
  const { data: u } = await admin.auth.admin.getUserById(data.user_id as string);
  const email = u?.user?.email;
  return email ? { userId: data.user_id as string, email } : null;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Daily: trial reminders. "Ending soon" goes out in the last 2 days of a trial that is
 * still running; "ended" within 3 days after it ran out, unless the workspace has since
 * paid. Each is sent once per trial.
 */
export async function sendTrialReminders(admin: SupabaseClient, now = new Date()) {
  const counts = { ending: 0, ended: 0, skipped: 0 };
  const { data: rows } = await admin
    .from('workspace_plans')
    .select('workspace_id, trial_ends_at, status')
    .eq('status', 'trialing')
    .gte('trial_ends_at', new Date(now.getTime() - 3 * DAY).toISOString())
    .lte('trial_ends_at', new Date(now.getTime() + 2 * DAY).toISOString());

  for (const r of (rows ?? []) as TrialRow[]) {
    const owner = await ownerOf(admin, r.workspace_id);
    if (!owner) {
      counts.skipped++;
      continue;
    }
    const endsAt = new Date(r.trial_ends_at);
    const meta = { userId: owner.userId, workspaceId: r.workspace_id };
    if (endsAt > now) {
      const daysLeft = Math.max(1, Math.ceil((endsAt.getTime() - now.getTime()) / DAY));
      const ok = await sendOnce(
        admin,
        `trial-ending:${r.workspace_id}:${r.trial_ends_at}`,
        { kind: 'trial-ending', ...meta },
        owner.email,
        trialEndingEmail({ endsOn: longDate(r.trial_ends_at), daysLeft, billingUrl: billingUrl() }),
      );
      if (ok) counts.ending++;
    } else {
      const ok = await sendOnce(
        admin,
        `trial-ended:${r.workspace_id}:${r.trial_ends_at}`,
        { kind: 'trial-ended', ...meta },
        owner.email,
        trialEndedEmail({ billingUrl: billingUrl() }),
      );
      if (ok) counts.ended++;
    }
  }
  return counts;
}

/**
 * After a sign-in link or OAuth callback signed someone in: queue the welcome email (only
 * a brand new account gets one, once). Runs after the response, so it never slows sign-in
 * and never breaks it.
 */
export function scheduleWelcome(supabase: SupabaseClient): void {
  if (!hasAdminSupabase() || !emailConfigured()) return;
  after(async () => {
    try {
      const { data } = await supabase.auth.getUser();
      if (data.user) await sendWelcomeOnce(createAdminSupabaseClient(), data.user);
    } catch {
      // A missed welcome must not affect sign-in.
    }
  });
}
