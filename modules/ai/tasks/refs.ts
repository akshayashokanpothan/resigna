/**
 * Short refs (S1, E1…) stand for ids in prompts: they are cheaper than UUIDs
 * and a model copies them reliably. A ref resolves only to an id the input
 * sent; anything else resolves to null and the item that cited it is dropped.
 */
export const ref = (prefix: string, index: number) => `${prefix}${index + 1}`;

export function resolveRef<T extends { id: string }>(
  prefix: string,
  items: readonly T[],
  value: string,
): string | null {
  const m = new RegExp(`^${prefix}(\\d+)$`).exec(value.trim());
  if (!m) return null;
  return items[Number(m[1]) - 1]?.id ?? null;
}
