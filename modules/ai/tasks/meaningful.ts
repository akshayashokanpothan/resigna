/**
 * True when the text holds a real phrase, not a placeholder like "..." that a weaker
 * engine can copy from the schema. Needs at least six letters or digits.
 */
export const isMeaningful = (text: string): boolean =>
  (text.match(/[\p{L}\p{N}]/gu) ?? []).length >= 6;

export const MEANINGFUL_MESSAGE = 'Write a real sentence, not a placeholder such as "...".';

/** False for text that is only dots and marks, such as "...". Short names like "Fee" pass. */
export const hasWords = (text: string): boolean => /[\p{L}\p{N}]/u.test(text);

const DOTS = /^[\s"'“”‘’]*(?:\.{2,}|…)[\s.…,"'“”‘’]*$/u;

/** Where a reply holds "..." instead of words, at any depth, e.g. "themes.0.name". */
export function placeholderPaths(value: unknown, path = ''): string[] {
  if (typeof value === 'string') return DOTS.test(value) ? [path] : [];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, v]) =>
    placeholderPaths(v, path ? `${path}.${key}` : key),
  );
}
