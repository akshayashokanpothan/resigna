/**
 * True when the text holds a real phrase, not a placeholder like "..." that a weaker
 * engine can copy from the schema. Needs at least six letters or digits.
 */
export const isMeaningful = (text: string): boolean =>
  (text.match(/[\p{L}\p{N}]/gu) ?? []).length >= 6;

export const MEANINGFUL_MESSAGE = 'Write a real sentence, not a placeholder such as "...".';
