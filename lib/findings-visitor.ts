import 'server-only';
import { headers } from 'next/headers';
import { visitorHash } from '@/modules/findings/shared';

/**
 * An opaque per-day visitor hash for unique counts: a one-way hash of a server
 * secret, the day, the address and the browser. It changes every day and the
 * address itself is never stored. Without the server secret, unique counts are
 * skipped (views are still counted).
 */
export async function currentVisitorHash(): Promise<string | null> {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  const h = await headers();
  const ip = (h.get('x-forwarded-for') ?? '').split(',')[0]?.trim() ?? '';
  return visitorHash({
    secret,
    day: new Date().toISOString().slice(0, 10),
    ip,
    agent: h.get('user-agent') ?? '',
  });
}
