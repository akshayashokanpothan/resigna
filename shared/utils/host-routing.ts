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

  const isPublicPage = PUBLIC_PAGES.includes(pathname);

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
