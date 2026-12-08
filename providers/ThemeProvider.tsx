'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import { THEME_STORAGE_KEY } from '@/shared/theme/theme';

/**
 * Light / Dark / System. next-themes writes `data-theme` on <html> from an inline script before
 * first paint (so there is no flash of the wrong theme), keeps the choice in localStorage, and
 * follows the OS live while "System" is selected. The signed-in choice is also saved on the
 * user's account (see ThemeSync), so it follows them across devices.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="data-theme"
      defaultTheme="dark"
      enableSystem
      themes={['light', 'dark']}
      storageKey={THEME_STORAGE_KEY}
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
