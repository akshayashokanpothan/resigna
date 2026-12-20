/**
 * Analytics consent, stored in this browser only.
 *   website (landing host): nothing is sent until the visitor presses Accept.
 *   app (signed in): on by default (product analytics, disclosed in the privacy policy); a person
 *   can switch it off in Settings → Preferences.
 * "Do Not Track" is always honoured.
 */
export type AnalyticsConsent = 'granted' | 'denied';

const KEY = 'resigna-analytics-consent';
const EVENT = 'resigna-analytics-consent-change';

export function readConsent(): AnalyticsConsent | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}

export function writeConsent(value: AnalyticsConsent): void {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    // Storage blocked: the choice just doesn't persist.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function onConsentChange(handler: () => void): () => void {
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

export function doNotTrack(): boolean {
  return navigator.doNotTrack === '1' || (window as { doNotTrack?: string }).doNotTrack === '1';
}

export type AnalyticsSurface = 'app' | 'website';

/** The landing host is the website; every other host is the app (also when there is no split). */
export function surfaceForHost(host: string, landingUrl: string | undefined): AnalyticsSurface {
  if (!landingUrl) return 'app';
  try {
    return new URL(landingUrl).host.toLowerCase() === host.toLowerCase() ? 'website' : 'app';
  } catch {
    return 'app';
  }
}

export function trackingAllowed(surface: AnalyticsSurface): boolean {
  if (doNotTrack()) return false;
  const c = readConsent();
  return surface === 'website' ? c === 'granted' : c !== 'denied';
}
