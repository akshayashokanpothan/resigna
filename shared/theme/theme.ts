/** Theme choice, set in Settings → Appearance. "system" follows the OS and updates live. */
export type ThemeChoice = 'light' | 'dark' | 'system';

export const THEME_CHOICES: readonly ThemeChoice[] = ['light', 'dark', 'system'];
export const THEME_STORAGE_KEY = 'resigna-theme';
/** Key on the Supabase auth user's metadata that carries the choice across devices. */
export const THEME_METADATA_KEY = 'theme';

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return typeof value === 'string' && (THEME_CHOICES as readonly string[]).includes(value);
}
