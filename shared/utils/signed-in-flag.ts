/**
 * A small "this browser has a Resigna session" flag the marketing site can read. The landing page
 * and the app are on different hosts, so the site cannot see the app's login cookies. The app's
 * proxy sets this flag (value "1", no tokens or personal data) on a cookie shared by both hosts
 * and clears it when the session ends. It only switches buttons; the app still checks the real
 * session on every request.
 */
export const SIGNED_IN_FLAG = 'resigna_signed_in';

/**
 * The cookie domain shared by the app and landing hosts: their longest common parent domain, at
 * least two labels (app.resigna.space and resigna.space share resigna.space; the beta hosts share
 * it too). Undefined when there is none (single host, localhost, unrelated domains), in which
 * case no flag is set. The beta and production hosts therefore share the flag, which only means
 * a person signed in on one may see "Open app" on the other until their session there is checked.
 */
export function signedInCookieDomain(appUrl: string, landingUrl: string): string | undefined {
  try {
    const app = new URL(appUrl).hostname.split('.').reverse();
    const landing = new URL(landingUrl).hostname.split('.').reverse();
    const shared: string[] = [];
    for (let i = 0; i < Math.min(app.length, landing.length); i++) {
      if (app[i] !== landing[i]) break;
      shared.push(app[i] as string);
    }
    if (shared.length < 2 || appUrl === landingUrl) return undefined;
    return shared.reverse().join('.');
  } catch {
    return undefined;
  }
}
