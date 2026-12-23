/**
 * Decides which site a request belongs to when the landing page and the app
 * live on separate hosts:
 *
 *   Production  landing resigna.space   app app.resigna.space
 *   Preview     landing beta.resigna.space  app beta.app.resigna.space
 *
 * When NEXT_PUBLIC_LANDING_URL is not set (local dev, CI) there is no split:
 * every host is the app, and the landing page is still reachable at /landing.
 */

import { ROUTES } from '@/shared/constants/routes';

export const LANDING_PATH = ROUTES.landing;

/**
 * Public pages that belong to the landing site and open without signing in: the privacy
 * policy, the terms of service (Google and Microsoft sign-in link both) and the FigJam
 * plugin help page (Figma's plugin review asks for it), plus the marketing pages.
 */
export const PUBLIC_PAGES: readonly string[] = [
  ROUTES.privacy,
  ROUTES.terms,
  ROUTES.figjamHelp,
  ROUTES.features,
  ROUTES.pricing,
  ROUTES.about,
  ROUTES.integrationsInfo,
  ROUTES.agentInfo,
  ROUTES.changelog,
  ROUTES.docs,
  ROUTES.forTeams,
  ROUTES.forStudents,
  ROUTES.support,
  ROUTES.lens,
];

export type HostRoute =
  /** Serve the app as usual (auth checks apply). */
  | { kind: 'app' }
  /** Serve the landing page for this request without auth checks. */
  | { kind: 'landing'; rewriteTo: string | null }
  /** Send the browser to another host. */
  | { kind: 'redirect'; to: string };

interface ResolveHostRouteInput {
  /** The request's Host header, e.g. `beta.resigna.space` or `localhost:3000`. */
  host: string | null;
  pathname: string;
  search: string;
  appUrl: string;
  landingUrl: string | undefined;
}

function hostOf(url: string): string {
  return new URL(url).host.toLowerCase();
}

export function resolveHostRoute({
  host,
  pathname,
  search,
  appUrl,
  landingUrl,
}: ResolveHostRouteInput): HostRoute {
  const requestHost = host?.toLowerCase() ?? '';

  const isPublicPage =
    PUBLIC_PAGES.includes(pathname) ||
    pathname === ROUTES.design ||
    pathname.startsWith(`${ROUTES.design}/`);

  // No split configured, or both URLs point at the same host.
  if (!landingUrl || hostOf(landingUrl) === hostOf(appUrl)) {
    return pathname === LANDING_PATH || isPublicPage
      ? { kind: 'landing', rewriteTo: null }
      : { kind: 'app' };
  }

  if (requestHost === hostOf(landingUrl)) {
    if (pathname === '/') return { kind: 'landing', rewriteTo: LANDING_PATH };
    if (isPublicPage) return { kind: 'landing', rewriteTo: null };
    if (pathname === LANDING_PATH) return { kind: 'redirect', to: new URL('/', landingUrl).href };
    // Anything else on the landing host belongs to the app (old links, /login, /projects/...).
    return { kind: 'redirect', to: new URL(pathname + search, appUrl).href };
  }

  // On the app host (or any other host, e.g. per-branch Vercel previews),
  // the landing page lives on its own host.
  if (pathname === LANDING_PATH && requestHost === hostOf(appUrl)) {
    return { kind: 'redirect', to: new URL('/', landingUrl).href };
  }
  if (isPublicPage && requestHost === hostOf(appUrl)) {
    return { kind: 'redirect', to: new URL(pathname, landingUrl).href };
  }

  return pathname === LANDING_PATH || isPublicPage
    ? { kind: 'landing', rewriteTo: null }
    : { kind: 'app' };
}

/** Paths that open on the admin host: the panel itself plus sign-in. Everything else is the app. */
const ADMIN_HOST_ALLOWED = ['/admin', '/login', '/forgot-password', '/reset-password', '/api/'];

/**
 * The admin host (NEXT_PUBLIC_ADMIN_URL, e.g. admin.resigna.space) serves only the admin panel.
 * Returns where to send the request, or null to serve it as it is (not the admin host, or an
 * allowed path). The panel's own checks (sign-in, platform_admins) still apply.
 */
export function resolveAdminHost(input: {
  host: string | null;
  pathname: string;
  adminUrl: string | undefined;
}): string | null {
  const { host, pathname, adminUrl } = input;
  if (!adminUrl || (host ?? '').toLowerCase() !== hostOf(adminUrl)) return null;
  if (ADMIN_HOST_ALLOWED.some((p) => pathname === p.replace(/\/$/, '') || pathname.startsWith(p))) {
    return null;
  }
  return new URL('/admin', adminUrl).href;
}

/**
 * The Evidence host (NEXT_PUBLIC_DESIGN_URL, e.g. evidence.resigna.space) serves only the public
 * design-system site, which lives under /design. `/` shows it; anything else goes to the site's home
 * (static assets never reach this check, see the proxy matcher). Returns null when this is not the Evidence host.
 */
export function resolveDesignHost(input: {
  host: string | null;
  pathname: string;
  designUrl: string | undefined;
}): { kind: 'rewrite'; to: string } | { kind: 'redirect'; to: string } | { kind: 'next' } | null {
  const { host, pathname, designUrl } = input;
  if (!designUrl || (host ?? '').toLowerCase() !== hostOf(designUrl)) return null;
  if (pathname === '/') return { kind: 'rewrite', to: ROUTES.design };
  if (pathname === ROUTES.design || pathname.startsWith(`${ROUTES.design}/`)) {
    return { kind: 'next' };
  }
  return { kind: 'redirect', to: '/' };
}
