'use client';

import { useEffect } from 'react';

const KEY = 'resigna-stale-reload';
const STALE =
  /ChunkLoadError|Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module|error loading dynamically imported module/i;

/**
 * After a release, a tab that was open before it can ask for script files that no longer exist.
 * The click then does nothing and a manual refresh is the only way out. This reloads the page
 * once (at most every 30 seconds, so it can never loop) when such a load failure is seen.
 */
export function StaleBundleRecovery() {
  useEffect(() => {
    const recover = (text: string) => {
      if (!STALE.test(text)) return;
      try {
        const last = Number(window.sessionStorage.getItem(KEY) ?? 0);
        if (Date.now() - last < 30_000) return;
        window.sessionStorage.setItem(KEY, String(Date.now()));
      } catch {
        return;
      }
      window.location.reload();
    };
    const onError = (e: ErrorEvent) => recover(`${e.error?.name ?? ''} ${e.message ?? ''}`);
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason as { name?: string; message?: string } | undefined;
      recover(`${r?.name ?? ''} ${r?.message ?? String(e.reason ?? '')}`);
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);
  return null;
}
