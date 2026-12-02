import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

export const RESEARCH_BUCKET = 'research-sources';

export interface PurgeResult {
  projectId: string;
  files: number;
  purged: boolean;
  error?: string;
}

/**
 * Every file under "<projectId>/" in the research bucket. Uploads sit at
 * "<project>/<source>/<file>", so this walks folders a few levels down.
 */
export async function listProjectFiles(
  admin: SupabaseClient,
  projectId: string,
): Promise<string[]> {
  const files: string[] = [];
  const walk = async (prefix: string, depth: number): Promise<void> => {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await admin.storage
        .from(RESEARCH_BUCKET)
        .list(prefix, { limit: 1000, offset });
      if (error) throw new Error(`could not list ${prefix}: ${error.message}`);
      for (const entry of data ?? []) {
        const path = `${prefix}/${entry.name}`;
        // Folders come back without an id.
        if (entry.id) files.push(path);
        else if (depth < 4) await walk(path, depth + 1);
      }
      if (!data || data.length < 1000) break;
    }
  };
  await walk(projectId, 0);
  return files;
}

/** Removes files in batches; storage accepts up to 1000 paths a call. */
async function removeFiles(admin: SupabaseClient, paths: string[]): Promise<void> {
  for (let i = 0; i < paths.length; i += 1000) {
    const { error } = await admin.storage.from(RESEARCH_BUCKET).remove(paths.slice(i, i + 1000));
    if (error) throw new Error(`could not remove files: ${error.message}`);
  }
}

/**
 * Permanently removes projects whose 30 days in the trash are up. Files go
 * first, so a failure leaves the project in the trash to be tried again the
 * next day rather than leaving files nobody can reach.
 */
export async function purgeExpiredProjects(admin: SupabaseClient): Promise<PurgeResult[]> {
  const { data, error } = await admin.rpc('expired_trashed_projects', { p_limit: 50 });
  if (error) throw new Error(error.message);

  const results: PurgeResult[] = [];
  for (const row of (data ?? []) as { id: string }[]) {
    const projectId = row.id;
    try {
      const { data: sources, error: sourceError } = await admin
        .from('research_sources')
        .select('storage_path')
        .eq('project_id', projectId)
        .not('storage_path', 'is', null);
      if (sourceError) throw new Error(sourceError.message);
      const paths = new Set<string>(
        (sources ?? []).map((s) => s['storage_path'] as string).filter(Boolean),
      );
      for (const path of await listProjectFiles(admin, projectId)) paths.add(path);
      await removeFiles(admin, [...paths]);

      const { data: purged, error: purgeError } = await admin.rpc('purge_trashed_project', {
        p_project_id: projectId,
      });
      if (purgeError) throw new Error(purgeError.message);
      results.push({ projectId, files: paths.size, purged: purged === true });
    } catch (e) {
      results.push({
        projectId,
        files: 0,
        purged: false,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  return results;
}
