import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Reads a feature flag set in the admin panel (Controls). A missing flag, or any read error, is
 * off, so a flag can never switch something on by accident. Works with the signed-in client.
 */
export async function isFeatureEnabled(supabase: SupabaseClient, key: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('platform_feature_flags')
    .select('enabled')
    .eq('key', key)
    .maybeSingle();
  if (error) return false;
  return (data as { enabled: boolean } | null)?.enabled === true;
}
