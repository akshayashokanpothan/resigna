/**
 * Turns a URL path into a page name for analytics: ids and share tokens become placeholders so
 * "/projects/<uuid>/sources/<uuid>" counts as one page, and only the `tab` query value is kept
 * (project tabs are separate screens). Nothing else from the URL is ever stored.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_ROUTES = new Set(['s', 'f', 'invite', 'guest-invite']);

/** Routes that are never tracked: admin itself, share links, invites, auth callbacks, print views. */
const UNTRACKED_PREFIXES = [
  '/admin',
  '/s/',
  '/f/',
  '/invite',
  '/guest-invite',
  '/reset-password',
  '/print',
  '/api/',
];

export function isTrackedPath(pathname: string): boolean {
  return !UNTRACKED_PREFIXES.some(
    (p) => pathname === p.replace(/\/$/, '') || pathname.startsWith(p),
  );
}

export function normalizeAnalyticsPath(pathname: string, tab?: string | null): string {
  const segs = pathname.split('/').map((s) => (UUID.test(s) || /^\d{5,}$/.test(s) ? '[id]' : s));
  if (TOKEN_ROUTES.has(segs[1] ?? '') && segs[2]) segs[2] = '[token]';
  let path = segs.join('/') || '/';
  if (path.length > 1) path = path.replace(/\/+$/, '');
  if (tab && /^[a-z-]{1,24}$/.test(tab)) path += `?tab=${tab}`;
  return path.slice(0, 200);
}
