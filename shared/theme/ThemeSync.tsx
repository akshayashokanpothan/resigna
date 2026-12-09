'use client';

import { useEffect } from 'react';
import { useTheme } from 'next-themes';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { THEME_METADATA_KEY, isThemeChoice } from './theme';

/**
 * Mounted once inside the signed-in app. Reads the theme saved on the account and, when it differs
 * from this browser's, applies it, so the choice follows the person across devices. The browser's
 * own copy (localStorage) already painted the first frame, so this only corrects a different device.
 */
export function ThemeSync() {
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    let cancelled = false;
    void createBrowserSupabaseClient()
      .auth.getUser()
      .then(({ data }) => {
        if (cancelled) return;
        const saved = data.user?.user_metadata?.[THEME_METADATA_KEY];
        if (isThemeChoice(saved) && saved !== theme) setTheme(saved);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // Run once per mount: later changes go through useThemeChoice, which saves them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
