import 'server-only';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export type Surface = 'app' | 'website';

export interface Overview {
  visitors: number;
  visitors_prev: number;
  sessions: number;
  sessions_prev: number;
  pageviews: number;
  pageviews_prev: number;
  median_seconds: number;
  rage_clicks: number;
  daily: { d: string; visitors: number; sessions: number }[];
  top_pages: { path: string; views: number; visitors: number }[];
  sources: { source: string; visitors: number }[];
  devices: { device: string; sessions: number }[];
  recent: { created_at: string; kind: string; path: string; who: string | null }[];
}

export interface Heatmap {
  clicks: number;
  sessions: number;
  rage: number;
  cells: { cx: number; cy: number; n: number }[];
  elements: { element: string; n: number }[];
  scroll: { depth: number; share: number }[];
}

export interface AdminUserRow {
  user_id: string;
  name: string | null;
  email: string;
  first_seen: string;
  last_seen: string;
  sessions: number;
  pageviews: number;
  rage_clicks: number;
  active_seconds: number;
}

export interface UserTimeline {
  user: { id: string; email: string; name: string | null; joined: string } | null;
  sessions: {
    session_id: string;
    started: string;
    seconds: number;
    pageviews: number;
    rage: number;
    device: string | null;
  }[];
  events: {
    created_at: string;
    session_id: string;
    kind: string;
    path: string;
    element: string | null;
    x_pct: number | null;
    y_px: number | null;
  }[];
}

export interface Funnel {
  steps: { label: string; count: number }[];
  pages: { path: string; views: number; visitors: number; rage: number }[];
}

export interface PageRow {
  path: string;
  views: number;
  visitors: number;
  clicks: number;
  rage: number;
  avg_scroll: number;
}

export interface PageDetail {
  views: number;
  views_prev: number;
  visitors: number;
  clicks: number;
  rage: number;
  daily: { d: string; views: number }[];
  referrers: { source: string; n: number }[];
  people: {
    user_id: string | null;
    who: string;
    views: number;
    clicks: number;
    last_seen: string;
  }[];
}

/** Admin reads go through SQL functions that check is_platform_admin() themselves. */
async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

export const getOverview = (surface: Surface, days: number) =>
  rpc<Overview>('admin_overview', { p_surface: surface, p_days: days });
export const getHeatmapPaths = (days: number) =>
  rpc<{ path: string; surface: Surface; clicks: number }[]>('admin_heatmap_paths', {
    p_days: days,
  });
export const getHeatmap = (path: string, days: number, device: string) =>
  rpc<Heatmap>('admin_heatmap', { p_path: path, p_days: days, p_device: device });
export const getUsers = (days: number, search: string) =>
  rpc<AdminUserRow[]>('admin_users', { p_days: days, p_search: search });
export const getUserTimeline = (id: string) =>
  rpc<UserTimeline>('admin_user_timeline', { p_user: id });
export const getFunnel = (days: number) => rpc<Funnel>('admin_funnel', { p_days: days });

export const getPages = (surface: Surface, days: number) =>
  rpc<PageRow[]>('admin_pages', { p_surface: surface, p_days: days });
export const getPageHeatmap = (
  path: string,
  surface: Surface,
  days: number,
  device: string,
  user: string | null,
) =>
  rpc<Heatmap>('admin_page_heatmap', {
    p_path: path,
    p_surface: surface,
    p_days: days,
    p_device: device,
    p_user: user,
  });
export interface PageLayout {
  vw: number;
  vh: number;
  boxes: [number, number, number, number, number][];
}
export const getPageLayout = (path: string, surface: Surface, device: string) =>
  rpc<PageLayout | null>('admin_page_layout', {
    p_path: path,
    p_surface: surface,
    p_device: device,
  });
export interface PageScreen {
  vw: number;
  vh: number;
  url: string;
}
/** The captured screen for a page, as a one-hour signed link, or null if none was captured. */
export async function getPageScreen(
  path: string,
  surface: Surface,
  device: string,
): Promise<PageScreen | null> {
  const row = await rpc<{ vw: number; vh: number; storage_path: string } | null>(
    'admin_page_screen',
    { p_path: path, p_surface: surface, p_device: device },
  );
  if (!row || !hasAdminSupabase()) return null;
  const { data } = await createAdminSupabaseClient()
    .storage.from('analytics-screens')
    .createSignedUrl(row.storage_path, 3600);
  return data?.signedUrl ? { vw: row.vw, vh: row.vh, url: data.signedUrl } : null;
}
export const getPageDetail = (path: string, surface: Surface, days: number) =>
  rpc<PageDetail>('admin_page_detail', { p_path: path, p_surface: surface, p_days: days });

export function parseDays(raw: string | undefined): 7 | 30 | 90 {
  return raw === '7' ? 7 : raw === '90' ? 90 : 30;
}
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}
export function delta(now: number, prev: number): { text: string; up: boolean } | null {
  if (!prev) return null;
  const pct = Math.round(((now - prev) / prev) * 100);
  return { text: `${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs previous period`, up: pct >= 0 };
}
