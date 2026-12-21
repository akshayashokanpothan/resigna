import { notFound } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { AdminShell } from '@/modules/analytics/admin/AdminShell';

export const metadata = { title: 'Admin', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/**
 * The admin panel. Only people listed in platform_admins (migration 0052) can open it; everyone
 * else gets the normal 404, so the page's existence is not revealed. Every data read is checked
 * again inside the database functions.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.rpc('is_platform_admin');
  if (data !== true) notFound();
  return <AdminShell>{children}</AdminShell>;
}
