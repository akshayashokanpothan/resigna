'use client';

import { useCallback, useRef, useSyncExternalStore } from 'react';
import { useTheme } from 'next-themes';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { THEME_METADATA_KEY, isThemeChoice, type ThemeChoice } from './theme';

/**
 * The theme choice (Light / Dark / System) for the signed-in user.
 * `setChoice` applies the theme at once (next-themes: <html data-theme>, localStorage), then saves
 * it on the account's user metadata so it follows the person to other devices. The save is best
 * effort: if it fails, the choice still holds in this browser.
 */
export function useThemeChoice() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  // next-themes only knows the stored value on the client; avoid a server/client mismatch.
  const mounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );

  const choice: ThemeChoice = mounted && isThemeChoice(theme) ? theme : 'dark';

  const lastSaved = useRef<ThemeChoice | null>(null);
  const setChoice = useCallback(
    (next: ThemeChoice) => {
      setTheme(next);
      // The card and its radio both fire for one click; save once.
      if (lastSaved.current === next) return;
      lastSaved.current = next;
      void createBrowserSupabaseClient()
        .auth.updateUser({ data: { [THEME_METADATA_KEY]: next } })
        .catch(() => undefined);
    },
    [setTheme],
  );

  return { choice, resolved: mounted ? (resolvedTheme ?? 'dark') : 'dark', setChoice, mounted };
}
