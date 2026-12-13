import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface EmailLogMeta {
  kind: string;
  userId?: string | null;
  workspaceId?: string | null;
}

/**
 * Claims the right to send one email: inserts the dedupe key. Returns false when the
 * email was already sent (or claimed). Call releaseEmail() if the send then fails, so a
 * later run can try again.
 */
export async function claimEmail(
  admin: SupabaseClient,
  dedupeKey: string,
  meta: EmailLogMeta,
): Promise<boolean> {
  const { error } = await admin.from('email_log').insert({
    dedupe_key: dedupeKey,
    kind: meta.kind,
    user_id: meta.userId ?? null,
    workspace_id: meta.workspaceId ?? null,
  });
  return !error;
}

export async function releaseEmail(admin: SupabaseClient, dedupeKey: string): Promise<void> {
  await admin.from('email_log').delete().eq('dedupe_key', dedupeKey);
}
