import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

/**
 * Test users are created with the local Supabase stack's admin API, so tests never
 * touch the live project. `npm run db:start` (or CI) provides these values.
 */
export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    throw new Error(
      'E2E tests need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from the local Supabase stack (see e2e/README.md).',
    );
  }
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    throw new Error(`Refusing to create test users on a non-local Supabase project: ${url}`);
  }
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

export interface TestUser {
  name: string;
  email: string;
  password: string;
}

export function newTestUser(prefix = 'e2e'): TestUser {
  const id = randomUUID().slice(0, 8);
  return {
    name: `Test Researcher ${id}`,
    email: `${prefix}-${id}@example.com`,
    password: `Pw-${randomUUID()}`,
  };
}

/** Creates a confirmed user; the database trigger gives them a workspace. */
export async function createConfirmedUser(prefix?: string): Promise<TestUser> {
  const user = newTestUser(prefix);
  const { error } = await adminClient().auth.admin.createUser({
    email: user.email,
    password: user.password,
    email_confirm: true,
    user_metadata: { name: user.name },
  });
  if (error) throw error;
  return user;
}

/**
 * What the magic link email would contain, read through the admin API instead of a mailbox:
 * the 6-digit code and the token hash used by /api/auth/confirm links.
 */
export async function generateMagicLink(
  email: string,
): Promise<{ code: string; tokenHash: string }> {
  const { data, error } = await adminClient().auth.admin.generateLink({
    type: 'magiclink',
    email,
  });
  if (error) throw error;
  return { code: data.properties.email_otp, tokenHash: data.properties.hashed_token };
}

/** Marks minutes of the project's workspace allowance as used this month (migration 0014). */
export async function spendTranscriptionMinutes(projectId: string, minutes: number): Promise<void> {
  const admin = adminClient();
  const { data: project, error } = await admin
    .from('projects')
    .select('workspace_id')
    .eq('id', projectId)
    .single();
  if (error) throw error;
  const { error: insertError } = await admin
    .from('transcription_usage')
    .insert({ workspace_id: project.workspace_id, project_id: projectId, minutes });
  if (insertError) throw insertError;
}
