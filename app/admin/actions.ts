'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { sendEmail } from '@/modules/email/server/send.server';

/**
 * Admin actions. Each calls a SQL function that re-checks is_platform_admin(), writes the audit
 * log in the same transaction and refuses a change without a reason. Result goes back to the page
 * as ?done= or ?error= so the page can show it.
 */
const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

function back(path: string, key: 'done' | 'error', message: string): never {
  const sep = path.includes('?') ? '&' : '?';
  redirect(`${path}${sep}${key}=${encodeURIComponent(message.slice(0, 200))}`);
}

/** Only same-site admin paths are allowed as a return address. */
function safePath(raw: string): string {
  return /^\/admin\/[A-Za-z0-9/_\-?=&.%]*$/.test(raw) ? raw : '/admin';
}

async function run(
  form: FormData,
  fn: string,
  args: Record<string, unknown>,
  okMessage: string,
): Promise<never> {
  const path = safePath(text(form, 'return'));
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) back(path, 'error', friendly(error.message));
  revalidatePath('/admin', 'layout');
  back(path, 'done', okMessage);
}

/** A database "not allowed" means the admin's role cannot make this change. */
const friendly = (message: string) =>
  /not allowed/i.test(message) ? "Your admin role can't make this change" : message;

export async function lockWorkspace(form: FormData) {
  const lock = text(form, 'lock') === '1';
  await run(
    form,
    'admin_set_workspace_lock',
    { p_workspace: text(form, 'workspace'), p_lock: lock, p_reason: text(form, 'reason') },
    lock ? 'Workspace locked' : 'Workspace unlocked',
  );
}

export async function extendTrial(form: FormData) {
  await run(
    form,
    'admin_extend_trial',
    {
      p_workspace: text(form, 'workspace'),
      p_days: Number(text(form, 'days')),
      p_reason: text(form, 'reason'),
    },
    'Trial extended',
  );
}

export async function setPlan(form: FormData) {
  await run(
    form,
    'admin_set_plan',
    {
      p_workspace: text(form, 'workspace'),
      p_plan: text(form, 'plan'),
      p_reason: text(form, 'reason'),
    },
    'Plan changed',
  );
}

export async function setWorkspaceAi(form: FormData) {
  const cap = text(form, 'cap');
  await run(
    form,
    'admin_set_workspace_ai',
    {
      p_workspace: text(form, 'workspace'),
      p_enabled: text(form, 'enabled') === '1',
      p_cap: cap === '' ? null : Number(cap),
      p_reason: text(form, 'reason'),
    },
    'AI settings saved',
  );
}

export async function updateIssue(form: FormData) {
  await run(
    form,
    'admin_update_issue',
    { p_id: text(form, 'id'), p_status: text(form, 'status') },
    'Report updated',
  );
}

/** Email a reply to the person who sent a report. The reply is logged by report, not by content. */
export async function replyToIssue(form: FormData) {
  const path = safePath(text(form, 'return'));
  const id = text(form, 'id');
  const message = text(form, 'message');
  if (message.length < 3) back(path, 'error', 'Write a reply first');
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc('admin_issue_reports', { p_status: '' });
  if (error) back(path, 'error', error.message);
  const report = (
    data as {
      id: string;
      ref_number: number;
      title: string;
      reporter_email: string | null;
      workspace_id: string | null;
    }[]
  ).find((r) => r.id === id);
  if (!report?.reporter_email) back(path, 'error', 'No email address for this report');
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const sent = await sendEmail({
    to: report.reporter_email,
    subject: `Re: ${report.title} (#${report.ref_number})`,
    html: `<p>${esc(message).replace(/\n/g, '<br>')}</p><p style="color:#666">About your report #${report.ref_number}: ${esc(report.title)}</p>`,
  });
  if (!sent) back(path, 'error', 'Email is not set up or was refused');
  await supabase.rpc('admin_note_action', {
    p_action: 'report.reply',
    p_target_type: 'issue_report',
    p_target_id: id,
    p_workspace: report.workspace_id,
    p_reason: null,
    p_detail: { length: message.length },
  });
  await supabase.rpc('admin_update_issue', { p_id: id, p_status: 'seen' });
  revalidatePath('/admin', 'layout');
  back(path, 'done', 'Reply sent');
}

/** Disable or re-enable an account (it cannot sign in while disabled). */
export async function setAccountDisabled(form: FormData) {
  const path = safePath(text(form, 'return'));
  const user = text(form, 'user');
  const disable = text(form, 'disable') === '1';
  const reason = text(form, 'reason');
  if (reason.length < 3) back(path, 'error', 'A reason is required');
  const supabase = await createServerSupabaseClient();
  const { data: role } = await supabase.rpc('admin_role');
  if (role !== 'owner') back(path, 'error', "Your admin role can't make this change");
  const { data: self } = await supabase.auth.getClaims();
  if (self?.claims?.sub === user) back(path, 'error', 'You cannot disable your own account');
  if (!hasAdminSupabase()) back(path, 'error', 'The service key is not set');
  const { error } = await createAdminSupabaseClient().auth.admin.updateUserById(user, {
    ban_duration: disable ? '876000h' : 'none',
  });
  if (error) back(path, 'error', error.message);
  await supabase.rpc('admin_note_action', {
    p_action: disable ? 'account.disable' : 'account.enable',
    p_target_type: 'user',
    p_target_id: user,
    p_workspace: null,
    p_reason: reason,
    p_detail: {},
  });
  revalidatePath('/admin', 'layout');
  back(path, 'done', disable ? 'Account disabled' : 'Account enabled');
}

const optionalDate = (f: FormData, k: string) => {
  const v = text(f, k);
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
};

export async function saveAnnouncement(form: FormData) {
  const id = text(form, 'id');
  await run(
    form,
    'admin_save_announcement',
    {
      p_id: id || null,
      p_kind: text(form, 'kind'),
      p_title: text(form, 'title'),
      p_body: text(form, 'body'),
      p_starts: optionalDate(form, 'starts'),
      p_ends: optionalDate(form, 'ends'),
      p_active: text(form, 'active') !== '0',
      p_reason: text(form, 'reason'),
    },
    id ? 'Announcement saved' : 'Announcement published',
  );
}

export async function saveFeatureFlag(form: FormData) {
  await run(
    form,
    'admin_save_feature_flag',
    {
      p_key: text(form, 'key').toLowerCase(),
      p_description: text(form, 'description'),
      p_enabled: text(form, 'enabled') === '1',
      p_reason: text(form, 'reason'),
    },
    'Flag saved',
  );
}

export async function setEngineSwitch(form: FormData) {
  const on = text(form, 'enabled') === '1';
  await run(
    form,
    'admin_set_engine_switch',
    { p_engine: text(form, 'engine'), p_enabled: on, p_reason: text(form, 'reason') },
    on ? 'Engine switched on' : 'Engine switched off',
  );
}

export async function createDataRequest(form: FormData) {
  await run(
    form,
    'admin_create_data_request',
    {
      p_kind: text(form, 'kind'),
      p_email: text(form, 'email'),
      p_workspace: text(form, 'workspace') || null,
      p_note: text(form, 'note'),
    },
    'Request logged',
  );
}

export async function updateDataRequest(form: FormData) {
  await run(
    form,
    'admin_update_data_request',
    { p_id: text(form, 'id'), p_status: text(form, 'status'), p_note: text(form, 'note') },
    'Request updated',
  );
}

export async function setAdminRole(form: FormData) {
  await run(
    form,
    'admin_set_admin',
    { p_email: text(form, 'email'), p_role: text(form, 'role'), p_reason: text(form, 'reason') },
    'Admin saved',
  );
}

export async function removeAdmin(form: FormData) {
  await run(
    form,
    'admin_remove_admin',
    { p_user: text(form, 'user'), p_reason: text(form, 'reason') },
    'Admin removed',
  );
}
